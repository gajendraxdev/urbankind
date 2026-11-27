import Link from "next/link";
import { categoryIcons, civicModules, type CivicModule } from "@/lib/iconography";
import { Icon } from "./icons";

export function CategoryIcon({ category }: { category: string }) {
  const known = Object.hasOwn(categoryIcons, category)
    ? (category as keyof typeof categoryIcons)
    : "other";
  return (
    <span className="category-icon" data-category={known} aria-hidden="true">
      <Icon name={categoryIcons[known]} />
    </span>
  );
}

export function ModuleIcon({ module }: { module: CivicModule }) {
  return (
    <span className="module-icon" data-module={module} aria-hidden="true">
      <Icon name={civicModules[module].icon} />
    </span>
  );
}

export function ModuleLinks() {
  return (
    <nav className="module-grid" aria-label="UrbanKind modules">
      {(Object.entries(civicModules) as [CivicModule, (typeof civicModules)[CivicModule]][]).map(
        ([module, item]) => (
          <Link className="module-link" href={item.href} key={module}>
            <ModuleIcon module={module} />
            <strong>{item.name}</strong>
            <span>{item.description}</span>
          </Link>
        ),
      )}
    </nav>
  );
}
