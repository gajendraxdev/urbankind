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
          Demo photographs illustrate a type of issue or activity. They do not document the example
          location, identify its organisers, or imply endorsement. Photos have been resized and JPEG
          encoded.
        </p>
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
