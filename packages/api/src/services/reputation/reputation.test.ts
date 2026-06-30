import { describe, expect, it } from "vitest";
import { classifySentiment } from "./index.js";
import { MockAiProvider, setAiProvider } from "../../ai/provider.js";

describe("classifySentiment", () => {
  it("uses the rating when present (no AI call needed)", async () => {
    expect(await classifySentiment(5, undefined)).toBe("positive");
    expect(await classifySentiment(1, undefined)).toBe("negative");
  });

  it("falls back to AI for mid ratings / text", async () => {
    setAiProvider(new MockAiProvider(() => '{"sentiment":"negative"}'));
    expect(await classifySentiment(3, "Agent never called me back, terrible.")).toBe("negative");
  });

  it("defaults to neutral with no rating and no text", async () => {
    expect(await classifySentiment(undefined, undefined)).toBe("neutral");
  });
});
