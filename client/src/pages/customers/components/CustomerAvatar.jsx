import React, { useState } from 'react';
import { initials, avatarUrl } from '../customerUtils';

// Profile photo, or the customer's initials when there is none (or it fails to load).
const CustomerAvatar = ({ customer, size = 'md', src: override }) => {
  const [failed, setFailed] = useState(null);
  const src = override || avatarUrl(customer);
  return (
    <span className={`cu-avatar is-${size}`} aria-hidden="true">
      {initials(customer)}
      {src && failed !== src && <img src={src} alt="" loading="lazy" onError={() => setFailed(src)} />}
    </span>
  );
};

export default CustomerAvatar;
