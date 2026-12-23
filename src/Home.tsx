import {
  BookOpen,
  Plus,
  ImagePlus,
  Trash2,
  FolderOpen,
  ArrowUpRight,
} from "lucide-react";
import { useRef, useState } from "react";
import type { NotebookEntry, Project } from "./types";
import { sampleImage } from "./samples";
import "./home.css";

const sampleNames = ["Flowers", "Animal", "Landscape", "Portrait"];
export function Home({
  notebooks,
  ready,
  onNew,
  onEdit,
  onDelete,
  onPage,
  onChoosePicture,
  onDropPicture,
  onSample,
  onProjects,
  recent,
  onResume,
}: {
  notebooks: NotebookEntry[];
  ready: boolean;
  onNew: () => void;
  onEdit: (entry: NotebookEntry) => void;
  onDelete: (entry: NotebookEntry) => Promise<boolean>;
  onPage: () => void;
  onChoosePicture: () => void;
  onDropPicture: (file?: File) => void;
  onSample: (name: string) => void;
  onProjects: () => void;
  recent: Project[];
  onResume: (p: Project) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [samples] = useState(() =>
    sampleNames.map((name) => ({ name, image: sampleImage(name) })),
  );
  const heading = useRef<HTMLHeadingElement>(null);

  async function confirmDeletion(entry: NotebookEntry, title: string) {
    if (
      !confirm(
        `Delete “${title}” and all pages in it from this device? Separately saved projects will remain.`,
      )
    )
      return;
    setDeleting(true);
    if (await onDelete(entry)) heading.current?.focus();
    setDeleting(false);
  }

  return (
    <main className="home-page">
      <div className="home-start">
        <section
          className="home-picture"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!deleting) onDropPicture(e.dataTransfer.files[0]);
          }}
        >
          <h1>Turn a picture into a coloring page.</h1>
          <p>
            Choose a photo or drop it here. Create printable dots or outlines
            right in your browser.
          </p>
          <button
            className="primary home-choose-picture"
            disabled={deleting}
            onClick={onChoosePicture}
          >
            <ImagePlus size={19} /> Choose a picture
          </button>
          <div className="home-quick-actions">
            <button disabled={deleting} onClick={onPage}>
              <Plus size={16} /> New page
            </button>
            <button disabled={deleting} onClick={onProjects}>
              <FolderOpen size={16} /> Open saved projects
            </button>
          </div>
        </section>
        <section className="home-samples" aria-labelledby="home-sample-heading">
          <h2 id="home-sample-heading">Try a sample</h2>
          <div className="home-sample-grid">
            {samples.map(({ name, image }) => (
              <button
                key={name}
                className="home-sample"
                aria-label={`Load ${name.toLowerCase()} sample`}
                disabled={deleting}
                onClick={() => onSample(name)}
              >
                <img src={image} alt="" />
                <span>
                  {name}
                  <ArrowUpRight size={12} aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
      {recent.length > 0 && (
        <section className="recent-pages">
          <h2>Recent pages</h2>
          <div>
            {recent.map((p) => (
              <button
                key={p.id}
                onClick={() => onResume(p)}
                disabled={deleting}
              >
                <img src={p.image} alt="" />
                <span>
                  {p.title || "Untitled page"}
                  <small>
                    {p.settings.width} × {p.settings.height} in ·{" "}
                    {p.settings.mode === "dots" ? "Dot Art" : "Line Art"}
                  </small>
                </span>
                <ArrowUpRight size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="home-section-heading">
        <h2 ref={heading} tabIndex={-1}>
          Your notebooks
        </h2>
        <div className="home-notebook-actions">
          <span>Saved automatically on this device</span>
          <button disabled={!ready || deleting} onClick={onNew}>
            <Plus size={16} /> Create notebook
          </button>
        </div>
      </div>
      {ready && !notebooks.length && <p>No notebooks yet.</p>}
      <div className="notebook-gallery">
        {notebooks.map((entry) => {
          const title = entry.notebook.title || "Untitled notebook";
          return (
            <article className="notebook-card" key={entry.id}>
              <button
                className="notebook-cover"
                aria-label={`Edit notebook ${title}`}
                disabled={deleting}
                onClick={() => onEdit(entry)}
              >
                {entry.notebook.pages[0] ? (
                  <img
                    src={entry.notebook.pages[0].image}
                    alt="First page photograph"
                  />
                ) : (
                  <BookOpen size={52} />
                )}
                <span>
                  {entry.notebook.pages.length}{" "}
                  {entry.notebook.pages.length === 1 ? "page" : "pages"}
                </span>
              </button>
              <h3>{title}</h3>
              <p>Edited {new Date(entry.updated).toLocaleDateString()}</p>
              <div className="notebook-card-actions">
                <button disabled={deleting} onClick={() => onEdit(entry)}>
                  Edit notebook
                </button>
                <button
                  className="delete-notebook"
                  aria-label={`Delete notebook ${title}`}
                  disabled={deleting}
                  onClick={() => confirmDeletion(entry, title)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Delete
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <details className="install-help">
        <summary>Add to iPhone Home Screen</summary>
        <p>
          Open this site in Safari, tap Share, choose Add to Home Screen, leave
          Open as Web App enabled if shown, then tap Add. Open the new icon to
          use the standalone app.
        </p>
      </details>
      <p className="home-privacy">
        Photos and notebooks stay in this browser. Export backups to move them
        between devices or installations.
      </p>
    </main>
  );
}
