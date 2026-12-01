import { useEffect, useRef } from "react";

const INTERACTIVE = "button:not(:disabled), a[href], [role='button'], [role='tab'], [data-jelly]";

/** A supplemental cursor halo and pointer-driven material response. Never hides the OS cursor. */
export function JellyInteractionLayer() {
	const haloRef = useRef<HTMLDivElement | null>(null);
	useEffect(() => {
		const halo = haloRef.current;
		const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
		if (!halo || reducedMotion.matches) return;
		let hovered: HTMLElement | null = null;
		let frame = 0;
		let x = -100;
		let y = -100;
		let visible = false;
		let pressed = false;
		const paint = () => {
			frame = 0;
			const scale = pressed ? 0.72 : hovered ? 1.45 : 1;
			halo.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale})`;
			halo.style.opacity = visible ? "1" : "0";
			halo.dataset.material = hovered ? "jelly" : "ring";
		};
		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(paint);
		};
		const clearHover = () => {
			hovered?.classList.remove("jelly-hover");
			hovered = null;
		};
		const onMove = (event: PointerEvent) => {
			x = event.clientX;
			y = event.clientY;
			visible = event.pointerType !== "touch";
			const next = event.target instanceof Element ? event.target.closest<HTMLElement>(INTERACTIVE) : null;
			if (next !== hovered) {
				clearHover();
				hovered = next;
				if (hovered) hovered.classList.add("jelly-hover");
			}
			if (hovered) {
				const rect = hovered.getBoundingClientRect();
				hovered.style.setProperty("--jelly-x", `${((event.clientX - rect.left) / Math.max(1, rect.width)) * 100}%`);
				hovered.style.setProperty("--jelly-y", `${((event.clientY - rect.top) / Math.max(1, rect.height)) * 100}%`);
			}
			schedule();
		};
		const onDown = (event: PointerEvent) => {
			pressed = true;
			const target = event.target instanceof Element ? event.target.closest(INTERACTIVE) : null;
			target?.classList.add("jelly-pressed");
			if (event.pointerType === "touch") {
				x = event.clientX;
				y = event.clientY;
				visible = true;
			}
			schedule();
		};
		const onUp = () => {
			pressed = false;
			document.querySelectorAll(".jelly-pressed").forEach((element) => element.classList.remove("jelly-pressed"));
			if (window.matchMedia("(pointer: coarse)").matches) visible = false;
			schedule();
		};
		const onLeave = () => {
			visible = false;
			clearHover();
			schedule();
		};
		window.addEventListener("pointermove", onMove, { passive: true });
		window.addEventListener("pointerdown", onDown, { passive: true });
		window.addEventListener("pointerup", onUp, { passive: true });
		window.addEventListener("pointercancel", onUp, { passive: true });
		document.documentElement.addEventListener("pointerleave", onLeave);
		return () => {
			cancelAnimationFrame(frame);
			clearHover();
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerdown", onDown);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onUp);
			document.documentElement.removeEventListener("pointerleave", onLeave);
		};
	}, []);
	return <div ref={haloRef} className="framecast-jelly-cursor" aria-hidden="true"><span /></div>;
}
