import { useId } from "react";
import type { AxcutAnnotationRegion } from "@/lib/ai-edition/schema";
import styles from "./BrowserAnnotationContent.module.css";

type Direction = NonNullable<AxcutAnnotationRegion["figureData"]>["arrowDirection"];

function arrowPoints(direction: Direction): [number, number, number, number] {
	switch (direction) {
		case "left": return [88, 50, 12, 50];
		case "up": return [50, 88, 50, 12];
		case "down": return [50, 12, 50, 88];
		case "up-right": return [18, 82, 82, 18];
		case "up-left": return [82, 82, 18, 18];
		case "down-right": return [18, 18, 82, 82];
		case "down-left": return [82, 18, 18, 82];
		default: return [12, 50, 88, 50];
	}
}

/** DOM pixels used only when no native compositor exists. */
export function BrowserAnnotationContent({
	annotation,
	containerHeight,
}: {
	annotation: AxcutAnnotationRegion;
	containerHeight: number;
}) {
	const markerId = `arrow-${useId().replace(/:/g, "")}`;
	if (annotation.type === "text") {
		const style = annotation.style;
		return (
			<div
				className={styles.text}
				data-animation={style.textAnimation ?? "none"}
				style={{
					color: style.color,
					backgroundColor: style.backgroundColor,
					fontFamily: style.fontFamily,
					fontWeight: style.fontWeight,
					fontStyle: style.fontStyle,
					textDecoration: style.textDecoration,
					textAlign: style.textAlign,
					justifyContent: style.textAlign === "left" ? "flex-start" : style.textAlign === "right" ? "flex-end" : "center",
					fontSize: Math.max(8, (style.fontSize / 1080) * containerHeight),
					padding: style.backgroundColor === "transparent" ? 0 : "0.16em 0.28em",
				}}
			>
				{annotation.content || annotation.textContent || ""}
			</div>
		);
	}
	if (annotation.type === "image") {
		const source = annotation.content || annotation.imageContent || "";
		return source ? <img className={styles.image} src={source} alt="Annotation" draggable={false} /> : null;
	}
	if (annotation.type === "figure") {
		const figure = annotation.figureData;
		const [x1, y1, x2, y2] = arrowPoints(figure?.arrowDirection ?? "right");
		const color = figure?.color ?? "#34B27B";
		return (
			<svg className={styles.arrow} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
				<defs>
					<marker id={markerId} viewBox="0 0 12 12" refX="9" refY="6" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
						<path d="M 1 1 L 11 6 L 1 11 L 4 6 z" fill={color} />
					</marker>
				</defs>
				<line
					x1={x1}
					y1={y1}
					x2={x2}
					y2={y2}
					stroke={color}
					strokeWidth={Math.max(2, (figure?.strokeWidth ?? 4) * 1.4)}
					strokeLinecap="round"
					markerEnd={`url(#${markerId})`}
					vectorEffect="non-scaling-stroke"
				/>
			</svg>
		);
	}
	const blur = annotation.blurData;
	return (
		<div
			className={styles.blur}
			data-kind={blur?.type ?? "mosaic"}
			style={{
				borderRadius: blur?.shape === "oval" ? "50%" : 4,
				backdropFilter: `blur(${Math.max(4, Math.min(40, blur?.intensity ?? 12))}px) saturate(.55)`,
				WebkitBackdropFilter: `blur(${Math.max(4, Math.min(40, blur?.intensity ?? 12))}px) saturate(.55)`,
			}}
			aria-label="Privacy mask"
		/>
	);
}
