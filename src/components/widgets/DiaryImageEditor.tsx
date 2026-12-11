/** Local-only photo cutting. Canvas APIs keep image processing and licenses
 * independent of third-party models. Background removal targets flat backdrops. */
import { useRef, useState, type PointerEvent } from "react";
type Point = { x: number; y: number };
export function DiaryImageEditor({
  src,
  onApply,
  onClose,
}: {
  src: string;
  onApply: (src: string) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState("rectangle");
  const [points, setPoints] = useState<Point[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const point = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    };
  };
  const apply = async (remove = false) => {
    setBusy(true);
    setError("");
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d")!;
      const coords = points.map((p) => ({
        x: p.x * canvas.width,
        y: p.y * canvas.height,
      }));
      if (!remove && coords.length > 1) {
        ctx.beginPath();
        if (mode === "free") {
          coords.forEach((p, i) =>
            i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y),
          );
          ctx.closePath();
        } else {
          const a = coords[0],
            b = coords.at(-1)!;
          if (mode === "circle")
            ctx.ellipse(
              (a.x + b.x) / 2,
              (a.y + b.y) / 2,
              Math.abs(b.x - a.x) / 2,
              Math.abs(b.y - a.y) / 2,
              0,
              0,
              Math.PI * 2,
            );
          else
            ctx.rect(
              Math.min(a.x, b.x),
              Math.min(a.y, b.y),
              Math.abs(a.x - b.x),
              Math.abs(a.y - b.y),
            );
        }
        ctx.clip();
      }
      ctx.drawImage(img, 0, 0);
      if (remove) {
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = image.data;
        const bg = [d[0], d[1], d[2]];
        const seen = new Uint8Array(canvas.width * canvas.height);
        const stack: number[] = [];
        for (let x = 0; x < canvas.width; x++) {
          stack.push(x, (canvas.height - 1) * canvas.width + x);
        }
        for (let y = 0; y < canvas.height; y++) {
          stack.push(y * canvas.width, y * canvas.width + canvas.width - 1);
        }
        while (stack.length) {
          const n = stack.pop()!;
          if (seen[n]) continue;
          seen[n] = 1;
          const k = n * 4;
          if (Math.hypot(d[k] - bg[0], d[k + 1] - bg[1], d[k + 2] - bg[2]) > 70)
            continue;
          d[k + 3] = 0;
          const x = n % canvas.width;
          if (x > 0) stack.push(n - 1);
          if (x < canvas.width - 1) stack.push(n + 1);
          if (n >= canvas.width) stack.push(n - canvas.width);
          if (n < canvas.width * (canvas.height - 1))
            stack.push(n + canvas.width);
        }
        ctx.putImageData(image, 0, 0);
      }
      // Trim transparent padding so a saved sticker has usable handles.
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let minX = canvas.width,
        minY = canvas.height,
        maxX = 0,
        maxY = 0;
      for (let y = 0; y < canvas.height; y++)
        for (let x = 0; x < canvas.width; x++)
          if (data[(y * canvas.width + x) * 4 + 3] > 10) {
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          }
      if (maxX < minX)
        throw new Error("Nothing is left of the image. Draw the selection again.");
      const out = document.createElement("canvas");
      out.width = maxX - minX + 1;
      out.height = maxY - minY + 1;
      out
        .getContext("2d")!
        .drawImage(
          canvas,
          minX,
          minY,
          out.width,
          out.height,
          0,
          0,
          out.width,
          out.height,
        );
      onApply(out.toDataURL("image/png"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't process the photo");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      className="diary-crop-overlay"
      role="dialog"
      aria-label="Make a sticker from a photo"
    >
      <div className="diary-crop-panel">
        <header>
          <strong>Crop photo</strong>
          <button onClick={onClose}>Close</button>
        </header>
        <select
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setPoints([]);
          }}
        >
          <option value="rectangle">Rectangle crop</option>
          <option value="circle">Circle crop</option>
          <option value="free">Freehand lasso</option>
        </select>
        <p>Draw an area on the photo, then apply.</p>
        <div
          ref={ref}
          className="diary-crop-stage"
          onPointerDown={(e) => {
            dragging.current = true;
            setPoints([point(e)]);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragging.current) {
              const next = point(e);
              setPoints((p) => (mode === "free" ? [...p, next] : [p[0], next]));
            }
          }}
          onPointerUp={() => {
            dragging.current = false;
          }}
        >
          <img src={src} alt="Photo to crop" draggable={false} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            {points.length > 1 &&
              (mode === "free" ? (
                <polygon
                  points={points
                    .map((p) => `${p.x * 100},${p.y * 100}`)
                    .join(" ")}
                />
              ) : mode === "circle" ? (
                <ellipse
                  cx={(points[0].x + points.at(-1)!.x) * 50}
                  cy={(points[0].y + points.at(-1)!.y) * 50}
                  rx={Math.abs(points[0].x - points.at(-1)!.x) * 50}
                  ry={Math.abs(points[0].y - points.at(-1)!.y) * 50}
                />
              ) : (
                <rect
                  x={Math.min(points[0].x, points.at(-1)!.x) * 100}
                  y={Math.min(points[0].y, points.at(-1)!.y) * 100}
                  width={Math.abs(points[0].x - points.at(-1)!.x) * 100}
                  height={Math.abs(points[0].y - points.at(-1)!.y) * 100}
                />
              ))}
          </svg>
        </div>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button
            disabled={busy || points.length < 2}
            onClick={() => void apply()}
          >
            Apply selection
          </button>
          <button disabled={busy} onClick={() => void apply(true)}>
            Remove solid background
          </button>
        </footer>
        <small>
          Background removal uses the color at the edges. For busy backgrounds,
          use freehand crop. Cropping a GIF makes it a still image.
        </small>
      </div>
    </div>
  );
}
