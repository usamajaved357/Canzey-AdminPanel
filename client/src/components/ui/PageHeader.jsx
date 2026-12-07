import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

/** Title row used at the top of every page. */
const PageHeader = ({ title, subtitle, actions, backTo, backLabel = 'Back' }) => {
  const navigate = useNavigate();
  return (
    <div className="cz-page-head">
      <div>
        {backTo && (
          <button type="button" className="cz-back" onClick={() => navigate(backTo)}>
            <ArrowLeft size={14} /> {backLabel}
          </button>
        )}
        <h1 className="cz-title">{title}</h1>
        {subtitle && <p className="cz-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="cz-head-actions">{actions}</div>}
    </div>
  );
};

export default PageHeader;
