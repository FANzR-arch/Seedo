/*
[INPUT]  ：domain or url (String), size (Number)
[OUTPUT] ：Image element with favicon or fallback icon
[POS]    ：UI Component
[DECISION]：Use Google S2 Service for high-quality favicons with simple fallback.
*/
import React, { useEffect, useState } from "react";
import { Globe } from "lucide-react";

const getDomain = (url) => {
  try {
    const u = new URL(url);
    return u.hostname;
  } catch (e) {
    return url; // Assume it's already a domain or invalid
  }
};

const Favicon = ({ url, domain, size = 16, className, style }) => {
  const [error, setError] = useState(false);

  const targetDomain = domain || getDomain(url);

  // Rows are reused across filters; a previous failure must not stick to a new domain
  useEffect(() => {
    setError(false);
  }, [targetDomain]);
  if (!targetDomain)
    return (
      <Globe
        size={size}
        className={className}
        style={{ ...style, opacity: 0.5 }}
      />
    );

  // Google S2 API: sz=64 gets higher res (32x32 or 64x64)
  const iconUrl = `https://www.google.com/s2/favicons?domain=${targetDomain}&sz=64`;

  if (error) {
    return (
      <Globe
        size={size}
        className={className}
        style={{ ...style, opacity: 0.5 }}
      />
    );
  }

  return (
    <img
      src={iconUrl}
      alt={targetDomain}
      width={size}
      height={size}
      className={className}
      style={{
        ...style,
        display: "block",
        borderRadius: "2px", // Slight rounding for web icons looks better
        objectFit: "contain",
      }}
      onError={() => setError(true)}
    />
  );
};

export default Favicon;
