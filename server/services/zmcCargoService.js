import dotenv from 'dotenv';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { adminInputToDb, dbUtcToIso } from '../utils/time.js';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env') });

export function resolveZmcEnvironment(envOverride = null) {
  const env = (envOverride || process.env.ZMC_ENVIRONMENT || 'sandbox').toLowerCase().trim();
  return env === 'prod' || env === 'production' ? 'prod' : 'sandbox';
}

function getCredentials(envOverride = null) {
  const env = resolveZmcEnvironment(envOverride);
  if (env === 'prod') {
    return {
      baseUrl: process.env.ZMC_PROD_URL,
      user: process.env.ZMC_PROD_USER,
      pass: process.env.ZMC_PROD_PASS,
      token: process.env.ZMC_PROD_TOKEN,
      companyId: process.env.ZMC_PROD_COMPANY_ID
    };
  }
  return {
    baseUrl: process.env.ZMC_SANDBOX_URL,
    user: process.env.ZMC_SANDBOX_USER,
    pass: process.env.ZMC_SANDBOX_PASS,
    token: process.env.ZMC_SANDBOX_TOKEN,
    companyId: process.env.ZMC_SANDBOX_COMPANY_ID
  };
}

function getAuthHeaders(creds) {
  // Official ZMC format: VToken = SHA256( BasicToken + Timestamp ), uppercase hex
  // Timestamp example: 2019-02-13T03:19:39.196+0000
  const timestamp = new Date().toISOString().replace('Z', '+0000');
  const vToken = crypto.createHash('sha256').update((creds.token || '') + timestamp).digest('hex').toUpperCase();

  return {
    Authorization: 'Basic ' + Buffer.from(`${creds.user}:${creds.pass}`).toString('base64'),
    Timestamp: timestamp,
    VToken: vToken
  };
}

function assertCredentials(creds, env) {
  const missing = [];
  if (!creds.baseUrl) missing.push('URL');
  if (!creds.user) missing.push('USER');
  if (!creds.pass) missing.push('PASS');
  if (!creds.token) missing.push('TOKEN (Basic Token for VToken hash — never sent in requests)');
  if (missing.length) {
    throw new Error(`ZMC ${env} credentials incomplete. Missing: ${missing.join(', ')}`);
  }
}

// ZMC's province/city lists are public and the same in sandbox and production,
// but each environment is queried on its own base URL. Cached for 24 hours.
const LIST_TTL_MS = 24 * 60 * 60 * 1000;
const listCache = new Map();

async function fetchList(envOverride, pathAndQuery) {
  const env = resolveZmcEnvironment(envOverride);
  const key = `${env}:${pathAndQuery}`;
  const hit = listCache.get(key);
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.data;

  const { baseUrl } = getCredentials(env);
  if (!baseUrl) throw new Error(`ZMC ${env} URL is not configured`);
  const response = await fetch(`${baseUrl}${pathAndQuery}`);
  if (!response.ok) throw new Error(`ZMC list request failed (${response.status})`);
  const body = await response.json();
  const data = Array.isArray(body) ? body : (body.data || []);
  listCache.set(key, { at: Date.now(), data });
  return data;
}

// ZMC sends local Iraq times like "2026-12-07 10:00:37" or "2026/12/07 10:00".
function zmcDateToIso(value) {
  if (!value) return null;
  return dbUtcToIso(adminInputToDb(String(value).trim().replace(/\//g, '-')));
}

// The plain and V1/V3/V4/V5 sticker endpoints currently return empty or tiny
// files; V2 returns the real label. Anything this small is not a usable PDF.
const LABEL_VERSIONS = [2, 5, 3, 4, 1, null];
const MIN_LABEL_BYTES = 2000;

export const zmcCargoService = {
  async getProvinces(envOverride = null) {
    const list = await fetchList(envOverride, '/api/lists/getProvincesList?language=en');
    return list
      .map(p => ({ id: Number(p.provinceId), name: p.provinceName }))
      .filter(p => p.id && p.name)
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async getCities(provinceId, envOverride = null) {
    if (!provinceId) return [];
    const list = await fetchList(
      envOverride,
      `/api/lists/getCitiesList?language=en&provinceId=${encodeURIComponent(provinceId)}`
    );
    return list
      .map(c => ({ id: Number(c.cityId), name: c.cityName, province_id: Number(c.provinceId) }))
      .filter(c => c.id && c.name)
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async bookLocalShipment(shippingData) {
    const env = resolveZmcEnvironment(shippingData?.env);
    const creds = getCredentials(env);
    assertCredentials(creds, env);
    const payload = {
      sourceCompanyId: creds.companyId || '1',
      boxes: [],
      bookedShipments: [
        {
          referenceNo: shippingData.referenceNo,
          customerName: shippingData.client_name,
          phoneNo: [shippingData.client_mobile],
          city: Number(shippingData.city_id),
          address: shippingData.location || 'N/A',
          boxId: '',
          codAmmount: Number(shippingData.cod_amount ?? shippingData.price),
          codCurrency: 2,
          totalWeight: Number(shippingData.total_weight || 1),
          contentType: shippingData.content_type || 'XPS',
          serviceType: shippingData.service_type || 'NCND',
          details: [
            {
              itemName: 'Order Items',
              weight: Number(shippingData.total_weight || 1),
              quantity: Number(shippingData.items_number || 1),
              price: Number(shippingData.price),
              currency: 2
            }
          ]
        }
      ]
    };

    console.log('\n--- ZMC API REQUEST (tryBookLocalShipment) ---');
    console.log('ENV:', env);
    console.log('URL:', `${creds.baseUrl}/api/tryBookLocalShipment`);
    console.log('-----------------------------------------------\n');

    const response = await fetch(`${creds.baseUrl}/api/tryBookLocalShipment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(creds)
      },
      body: JSON.stringify(payload)
    });

    const responseText = await response.text();
    let data;
    try {
      data = JSON.parse(responseText);
    } catch (e) {
      data = { status: response.status, message: responseText || 'Empty response from server' };
    }
    
    return data;
  },

  /** Current status. Works with our reference or ZMC's tracking number. */
  async getShipmentStatus(referenceId, envOverride = null) {
    const creds = getCredentials(envOverride);
    assertCredentials(creds, resolveZmcEnvironment(envOverride));
    const response = await fetch(
      `${creds.baseUrl}/api/getShipmentStatus?referenceId=${encodeURIComponent(referenceId)}`,
      { headers: getAuthHeaders(creds) }
    );
    if (response.status === 401) return { found: false, message: 'ZMC rejected the credentials (401).' };
    const body = await response.json().catch(() => ({}));
    if (!body?.data || String(body.status) === '424') {
      return { found: false, message: body?.message === 'NoDataFound' ? 'ZMC has no shipment with this reference.' : (body?.message || `ZMC returned ${response.status}`) };
    }
    return {
      found: true,
      status: body.data.shipmentStatus || '',
      statusCode: body.data.statusCode || null,
      statusDate: zmcDateToIso(body.data.statusDate),
      rejectReason: body.data.rejectReason || null,
    };
  },

  /** Full status history, newest first. */
  async getShipmentTracking(referenceId, envOverride = null) {
    const creds = getCredentials(envOverride);
    assertCredentials(creds, resolveZmcEnvironment(envOverride));
    const response = await fetch(
      `${creds.baseUrl}/api/getShipmentTracking?referenceId=${encodeURIComponent(referenceId)}`,
      { headers: getAuthHeaders(creds) }
    );
    const body = await response.json().catch(() => ({}));
    const list = Array.isArray(body?.data?.statusList) ? body.data.statusList : [];
    return list
      .map(item => ({
        status: String(item.enStatus || item.status || '').replace(/\s*=>\s*$/, '').trim(),
        statusCode: item.statusCode || null,
        date: zmcDateToIso(item.statusDate),
        rejectReason: item.rejectReason || null,
      }))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  },

  /**
   * Label PDF for a booked shipment (pass ZMC's tracking number). Tries the
   * sticker versions in LABEL_VERSIONS order and skips empty/tiny files.
   */
  async downloadLabel(trackingNo, envOverride = null) {
    const creds = getCredentials(envOverride);
    assertCredentials(creds, resolveZmcEnvironment(envOverride));
    let lastMessage = 'ZMC returned no usable label for this shipment.';
    for (const version of LABEL_VERSIONS) {
      const suffix = version ? `-V${version}` : '';
      const response = await fetch(
        `${creds.baseUrl}/api/downloadParcelSticker${suffix}?referenceNo=${encodeURIComponent(trackingNo)}`,
        { headers: getAuthHeaders(creds) }
      );
      const contentType = response.headers.get('content-type') || '';
      const buffer = Buffer.from(await response.arrayBuffer());
      if (contentType.includes('application/json')) {
        try { lastMessage = JSON.parse(buffer.toString()).message || lastMessage; } catch { /* ignore */ }
        continue;
      }
      if (response.ok && buffer.length >= MIN_LABEL_BYTES && buffer.subarray(0, 4).toString() === '%PDF') {
        return { success: true, pdfBuffer: buffer, version: version || 'plain' };
      }
    }
    return { success: false, message: lastMessage };
  },

  /** Real credential check: an authenticated read that changes nothing. */
  async testConnection(envOverride = null) {
    const env = resolveZmcEnvironment(envOverride);
    const creds = getCredentials(env);
    assertCredentials(creds, env);
    const label = env === 'prod' ? 'production' : 'sandbox';
    try {
      const response = await fetch(`${creds.baseUrl}/api/getSupplierAddressList`, {
        headers: getAuthHeaders(creds)
      });
      if (response.status === 401 || response.status === 403) {
        return { success: false, message: `ZMC ${label} rejected the credentials (${response.status}). Check the ZMC values in the server .env.` };
      }
      const body = await response.json().catch(() => null);
      if (response.ok && body && String(body.status) === '200') {
        return { success: true, message: `Connected to ZMC ${label}. Credentials accepted.` };
      }
      return { success: false, message: `ZMC ${label} answered ${response.status}: ${body?.message || 'unexpected response'}` };
    } catch (error) {
      return { success: false, message: `Could not reach ZMC ${label}: ${error.message}` };
    }
  }
};
