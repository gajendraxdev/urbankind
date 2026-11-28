import Link from "next/link";
import sources from "../../public/media/demo-v2/sources.json";
import { SiteHeader } from "@/components/site-header";

export const metadata = { title: "Photo credits" };

export default function PhotoCreditsPage() {
  return (
    <>
      <SiteHeader />
      <main className="legal-page marketing-wrap">
        <Link className="text-link" href="/explore">
          Back to issues
        </Link>
        <h1>Photo credits</h1>
        <p>
          Photograph sources, creators and licences are listed below. Photos have been resized and
          JPEG encoded.
        </p>
        <section className="panel form-stack">
          <h2>Community photo collection</h2>
          <p>
            Additional photographs and original illustrations have individual source, creator,
            licence and image-adjustment records in the collection credits.
          </p>
          <a className="text-link" href="/media/demo-v3/sources.json">
            Browse the complete collection credits
          </a>
        </section>
        {sources.map((source) => (
          <section className="panel form-stack" id={source.file} key={source.file}>
            <h2>{source.file}</h2>
            <p>
              {source.title.replace(/^File:/, "")} · {source.author}
            </p>
            <div className="button-row">
              <a className="text-link" href={source.source}>
                Original photograph
              </a>
              <a className="text-link" href={source.licenseUrl}>
                {source.license}
              </a>
            </div>
          </section>
        ))}
      </main>
    </>
  );
}
