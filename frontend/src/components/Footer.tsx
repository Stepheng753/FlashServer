const LINKS = [
  { label: 'API Docs', href: '/api/docs' },
  { label: 'stepheng753.com', href: 'https://stepheng753.com/' },
  { label: 'Crossroads Tutoring', href: 'https://www.crossroadstutoring.com/' },
  { label: 'Photos', href: 'https://pics.stepheng753.com/photos' },
  { label: 'Videos', href: 'https://vids.stepheng753.com/web/#/home' },
];

export function Footer() {
  return (
    <footer className="site-footer">
      {LINKS.map((link) => (
        <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer">
          {link.label}
        </a>
      ))}
    </footer>
  );
}
