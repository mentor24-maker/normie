import Link from "next/link";

const HOME_TILES: ReadonlyArray<{ href: string; name: string; line: string }> = [
  { href: "/admin/polls", name: "Polls", line: "Import, review and publish poll questions." },
  { href: "/admin/builder", name: "Builder", line: "Pages, templates and saved modules." },
  { href: "/admin/gallery", name: "Gallery", line: "The media library for pages and polls." },
  { href: "/admin/shop", name: "Shop", line: "Products for merch modules." },
  { href: "/admin/game", name: "Game", line: "Levels, scoring and rewards." },
  { href: "/admin/blog", name: "Blog", line: "Posts, topics, categories and tags." },
  { href: "/admin/crypto", name: "Crypto", line: "Linked wallets and $NORMIE balances." },
  { href: "/admin/users", name: "Users", line: "Players, their answers and points." },
  { href: "/admin/team", name: "Team", line: "Team accounts and roles." }
];

export default function AdminDashboardPage() {
  return (
    <section className="admin-stack">
      <div className="alphire-admin-title-row">
        <div>
          <h1 className="alphire-admin-title">Home</h1>
          <p className="alphire-admin-title-line">Pick a screen to work on.</p>
        </div>
      </div>
      <div className="alphire-admin-tiles">
        {HOME_TILES.map((tile) => (
          <Link className="alphire-admin-tile" href={tile.href} key={tile.href}>
            <span className="alphire-admin-tile-name">{tile.name}</span>
            <span className="alphire-admin-tile-line">{tile.line}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
