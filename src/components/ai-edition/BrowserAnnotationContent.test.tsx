// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { AxcutAnnotationRegion } from "@/lib/ai-edition/schema";
import { BrowserAnnotationContent } from "./BrowserAnnotationContent";

function annotation(overrides: Partial<AxcutAnnotationRegion>): AxcutAnnotationRegion {
	return {
		id: "annotation-1",
		type: "text",
		startMs: 0,
		endMs: 5_000,
		position: { x: 10, y: 10 },
		size: { width: 50, height: 20 },
		zIndex: 1,
		content: "Edited words",
		textContent: "",
		style: { textAnimation: "pop", fontSize: 32, color: "#ffffff" },
		...overrides,
	} as AxcutAnnotationRegion;
}

describe("BrowserAnnotationContent", () => {
	it("renders the inspector's content instead of the legacy empty text slot", () => {
		render(<BrowserAnnotationContent annotation={annotation({})} containerHeight={540} />);
		expect(screen.getByText("Edited words").getAttribute("data-animation")).toBe("pop");
	});

	it("falls back to legacy text when content is empty", () => {
		render(
			<BrowserAnnotationContent
				annotation={annotation({ content: "", textContent: "Legacy words", style: { fontSize: 32 } })}
				containerHeight={540}
			/>,
		);
		expect(screen.getByText("Legacy words")).not.toBeNull();
	});

	it("uses the inspector's image content before the legacy image slot", () => {
		const { container } = render(
			<BrowserAnnotationContent
				annotation={annotation({ type: "image", content: "data:image/png;base64,new", imageContent: "data:image/png;base64,old" })}
				containerHeight={540}
			/>,
		);
		expect(container.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,new");
	});
});
