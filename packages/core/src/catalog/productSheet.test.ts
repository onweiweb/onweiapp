import { describe, expect, it } from "vitest";
import { guessChipIcon, parseCsv, readProductSheet } from "./productSheet";

const SHEET = [
  "Name,OnWei Flow Pose-itive,OnWei FlowSweat-heart",
  "MRP,2350,5250",
  "Discounted Price (20% discount),1880,4200",
  'Title (60–65 characters),"6mm PVC Yoga & Pilates Mat | Lies Flat",PU Mat',
  'Feature chip 1,"No curl, lies flat",Sweat activated PU grip',
  "Warranty line,Free 6-month warranty. (See what's covered → linked to a page),Same. (See what's covered)",
  "Pre-order disclaimer,Your paddle is being made.,Your paddle is being made.",
  "Performance Sliders,,",
  "Slider: Surface Grip,80,90",
  "Rating note,Based on testing.,Based on testing.",
  "Description,,",
  'Description,"Grippy top -A woven top.\nStays put- Dots grip.",One line.',
  "Material and specs,,",
  "Weight,1.6 kg,3.2 kg",
  "Who it's for,,",
  "Who it's for,You work out most days.,You sweat.",
  "Looking for,Grip,Wet grip",
  "FAQs,,",
  'FAQs,"Which side goes up?\nRibbed side up.\n\nDoes it curl?\nNo.",',
  'Comparison table: "Find your wei",,',
  "Price,2350,5250",
  "Weight/Easy Carry,1.6 kg,3.2 kg",
  "Trust strip,,",
  "Trust strip heading,We did it the long wei,",
  "Trust strip,25+ builds · 100+ trials,25+ builds · 100+ trials",
  "For images,,",
  "Tagline,Glass half full.,",
  ',"All Pop, No Sting",',
].join("\n");

describe("product sheet", () => {
  it("reads quoted cells with commas and line breaks", () => {
    expect(parseCsv('a,"b, c","d\ne"\nf,g,h')).toEqual([
      ["a", "b, c", "d\ne"],
      ["f", "g", "h"],
    ]);
  });

  it("maps each column to a product, fixing known slips", () => {
    const [mat, sweat] = readProductSheet(SHEET);
    expect(mat).toMatchObject({
      name: "OnWei Flow Pose-itive",
      slug: "onwei-flow-pose-itive",
      mrp: 2350,
      discounted: 1880,
      warrantyText: "Free 6-month warranty.",
      preorderNote: "Your mat is being made.",
      ratings: [{ label: "Surface Grip", value: 80 }],
      ratingNote: "Based on testing.",
      description: "Grippy top- A woven top.\nStays put- Dots grip.",
      specs: [{ label: "Weight", value: "1.6 kg" }],
      whoThisIsFor: "You work out most days.\nLooking for: Grip",
      faqs: [
        { question: "Which side goes up?", answer: "Ribbed side up." },
        { question: "Does it curl?", answer: "No." },
      ],
      compareRows: [{ label: "Weight/Easy Carry", value: "1.6 kg" }],
      trustHeading: "We did it the long wei",
      trustPoints: ["25+ builds", "100+ trials"],
      taglines: ["Glass half full.", "All Pop, No Sting"],
    });
    expect(mat!.featureChips).toEqual([
      { icon: "flat", title: "No curl, lies flat", text: "" },
    ]);
    expect(sweat!.name).toBe("OnWei Flow Sweat-heart");
    expect(sweat!.faqs).toEqual([]);
  });

  it("guesses chip icons from their words", () => {
    expect(guessChipIcon("Japanese Toray T700 Raw Carbon")).toBe("layers");
    expect(guessChipIcon("Silicon Carbide Grit")).toBe("zap");
  });
});
