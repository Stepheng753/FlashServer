const COLUMNS = [
  { heading: 'Developer', links: [{ label: 'API Docs', href: '/api/docs' }] },
  {
    heading: 'Websites',
    links: [
      { label: 'StephenG753', href: 'https://stepheng753.com/' },
      { label: 'Crossroads Tutoring', href: 'https://www.crossroadstutoring.com/' },
    ],
  },
  {
    heading: 'Media',
    links: [
      { label: 'Photos', href: 'https://pics.stepheng753.com/photos' },
      { label: 'Videos', href: 'https://vids.stepheng753.com/web/#/home' },
    ],
  },
];

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <img src="/static/flash.png" alt="" />
          <div>
            <strong>Flash Server</strong>
            <span>Tutoring, invoicing, finance and server monitoring</span>
          </div>
        </div>
        <nav className="site-footer-columns" aria-label="Footer">
          {COLUMNS.map((column) => (
            <div key={column.heading}>
              <h2>{column.heading}</h2>
              {column.links.map((link) => (
                <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer">
                  {link.label}
                </a>
              ))}
            </div>
          ))}
        </nav>
      </div>
      <div className="site-footer-legal">
        © {new Date().getFullYear()} StephenG753
      </div>
    </footer>
  );
}
