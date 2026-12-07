import React from 'react';
import { Link } from 'react-router-dom';
import Layout from '../../components/layout/Layout';

const NotFound = () => (
  <Layout>
    <div style={{ maxWidth: 520, margin: '80px auto', textAlign: 'center', padding: '0 20px' }}>
      <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 12 }}>Page not found</h1>
      <p style={{ color: '#64748b', marginBottom: 24 }}>
        This page does not exist in the admin panel. Check the address or pick a page from the menu.
      </p>
      <Link to="/home" style={{ fontWeight: 700, color: '#e0533d' }}>Go to Home</Link>
    </div>
  </Layout>
);

export default NotFound;
