import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import Layout from '../../components/layout/Layout';

const NotFound = () => (
  <Layout>
    <div className="cz-page">
      <div className="cz-card" style={{ maxWidth: 520, margin: '48px auto 0' }}>
        <div className="cz-empty">
          <Compass />
          <h1 className="cz-empty-title" style={{ margin: 0 }}>Page not found</h1>
          <p style={{ margin: 0 }}>This page does not exist in the admin panel. Check the address or pick a page from the menu.</p>
          <Link to="/home" className="cz-btn cz-btn-primary" style={{ marginTop: 10 }}>Go to Home</Link>
        </div>
      </div>
    </div>
  </Layout>
);

export default NotFound;
