import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

/** เลื่อนหน้าทีละ "หน้าจอ" (เว้นส่วนหัวที่ติดอยู่ด้านบนไว้ ~ 15%) */
function scrollByPage(direction: 1 | -1) {
  const step = Math.round(window.innerHeight * 0.85);
  window.scrollBy({ top: direction * step, behavior: "smooth" });
}

function scrollToEdge(edge: "top" | "bottom") {
  window.scrollTo({
    top: edge === "top" ? 0 : document.documentElement.scrollHeight,
    behavior: "smooth",
  });
}

/**
 * ปุ่มลอยมุมขวาล่างสำหรับเลื่อนหน้า + ทำให้ PageUp / PageDown / Ctrl+Home / Ctrl+End
 * ใช้งานได้แม้เคอร์เซอร์อยู่ในช่องกรอกข้อมูล (ซึ่งปกติเบราว์เซอร์จะไม่เลื่อนหน้าให้)
 */
export function PageScroller() {
  const [progress, setProgress] = useState(0); // 0–1

  useEffect(() => {
    function update() {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.shiftKey || event.metaKey) return;

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      // <select> ใช้ PageUp/PageDown เปลี่ยนตัวเลือก, textarea/contenteditable ต้องคงพฤติกรรมเดิม
      if (tag === "SELECT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      // ช่องเลือกวันที่/ตัวเลข ใช้ปุ่มนี้เปลี่ยนค่าเอง
      if (tag === "INPUT") {
        const type = (target as HTMLInputElement).type;
        if (["date", "datetime-local", "month", "time", "number", "range"].includes(type)) return;
      }

      if (event.ctrlKey) {
        if (event.key === "Home") {
          event.preventDefault();
          scrollToEdge("top");
        } else if (event.key === "End") {
          event.preventDefault();
          scrollToEdge("bottom");
        }
        return;
      }

      // ในช่อง input ปกติเบราว์เซอร์ไม่เลื่อนหน้าให้ จึงทำเอง (นอกช่อง input ปล่อยให้เบราว์เซอร์จัดการ)
      if (tag === "INPUT") {
        if (event.key === "PageDown") {
          event.preventDefault();
          scrollByPage(1);
        } else if (event.key === "PageUp") {
          event.preventDefault();
          scrollByPage(-1);
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const atTop = progress < 0.01;
  const atBottom = progress > 0.99;
  const percent = Math.round(progress * 100);
  const R = 17;
  const C = 2 * Math.PI * R;

  const arrowClass =
    "flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md shadow-primary/30 " +
    "transition-all duration-200 hover:scale-105 hover:shadow-lg active:scale-95 " +
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 " +
    "disabled:pointer-events-none disabled:scale-90 disabled:opacity-0";

  return (
    <div
      role="group"
      aria-label="ปุ่มเลื่อนหน้า"
      className="fixed bottom-24 right-4 z-30 flex flex-col items-center gap-2 md:bottom-8 md:right-8 print:hidden"
    >
      <button
        type="button"
        aria-label="เลื่อนขึ้นทีละหน้า (PageUp)"
        title="เลื่อนขึ้น (PageUp) · กดค้าง Ctrl เพื่อไปบนสุด"
        disabled={atTop}
        onClick={(e) => (e.ctrlKey ? scrollToEdge("top") : scrollByPage(-1))}
        className={arrowClass}
      >
        <ChevronUp aria-hidden="true" className="size-6" />
      </button>

      {/* วงแหวนแสดงตำแหน่งในหน้า กดเพื่อสลับบนสุด/ล่างสุด */}
      <button
        type="button"
        aria-label={`อ่านถึง ${percent}% · กดเพื่อ${progress > 0.5 ? "ไปบนสุด" : "ไปล่างสุด"}`}
        title={progress > 0.5 ? "ไปบนสุด" : "ไปล่างสุด"}
        onClick={() => scrollToEdge(progress > 0.5 ? "top" : "bottom")}
        className="relative flex size-11 items-center justify-center rounded-full bg-card/95 shadow-md ring-1 ring-border backdrop-blur-md transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <svg viewBox="0 0 44 44" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
          <circle cx="22" cy="22" r={R} fill="none" strokeWidth="3" className="stroke-muted" />
          <circle
            cx="22"
            cy="22"
            r={R}
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            className="stroke-primary transition-[stroke-dashoffset] duration-150"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
          />
        </svg>
        <span className="relative text-[11px] font-bold tabular-nums text-foreground">{percent}</span>
      </button>

      <button
        type="button"
        aria-label="เลื่อนลงทีละหน้า (PageDown)"
        title="เลื่อนลง (PageDown) · กดค้าง Ctrl เพื่อไปล่างสุด"
        disabled={atBottom}
        onClick={(e) => (e.ctrlKey ? scrollToEdge("bottom") : scrollByPage(1))}
        className={arrowClass}
      >
        <ChevronDown aria-hidden="true" className="size-6" />
      </button>
    </div>
  );
}
