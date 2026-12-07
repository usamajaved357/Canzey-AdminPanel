import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import Layout from '../../components/layout/Layout';

const NoAccess = () => (
  <Layout>
    <div className="cz-page">
      <div className="cz-card" style={{ maxWidth: 520, margin: '48px auto 0' }}>
        <div className="cz-empty">
          <ShieldOff />
          <h1 className="cz-empty-title" style={{ margin: 0 }}>You don't have access</h1>
          <p style={{ margin: 0 }}>Your role can manage your own profile and password only. Ask a super admin if you need more access.</p>
          <Link to="/profile" className="cz-btn cz-btn-primary" style={{ marginTop: 10 }}>Go to my profile</Link>
        </div>
      </div>
    </div>
  </Layout>
);

export default NoAccess;
