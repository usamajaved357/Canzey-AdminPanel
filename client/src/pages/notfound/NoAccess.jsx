import React from 'react';
import { Link } from 'react-router-dom';
import Layout from '../../components/layout/Layout';

const NoAccess = () => (
  <Layout>
    <div style={{ maxWidth: 520, margin: '80px auto', textAlign: 'center', padding: '0 20px' }}>
      <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 12 }}>You don't have access</h1>
      <p style={{ color: '#64748b', marginBottom: 24 }}>
        Your role can manage your own profile and password only. Ask a super admin if you need more access.
      </p>
      <Link to="/profile" style={{ fontWeight: 700, color: '#e0533d' }}>Go to my profile</Link>
    </div>
  </Layout>
);

export default NoAccess;
