export function SocialLinks() {
  return (
    <nav className="brand-social-links" aria-label="UrbanKind social profiles">
      <a
        href="https://www.instagram.com/urbankind_app/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Instagram: @urbankind_app (opens in a new tab)"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
          focusable="false"
        >
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
        <span>@urbankind_app</span>
      </a>
      <a
        href="https://x.com/UrbanKind_App"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="X: @UrbanKind_App (opens in a new tab)"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.64 7.584H.47l8.6-9.835L0 1.154h7.594l5.243 6.932 6.064-6.933Zm-1.29 19.49h2.039L6.487 3.24H4.3l13.311 17.403Z" />
        </svg>
        <span>@UrbanKind_App</span>
      </a>
    </nav>
  );
}
