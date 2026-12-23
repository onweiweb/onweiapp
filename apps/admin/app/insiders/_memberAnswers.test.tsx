import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { MemberAnswers } from "./_memberAnswers";

beforeAll(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

const empty = {
  activity: null,
  joinReasons: [],
  sessionPick: null,
  gearWish: null,
  approvedOn: null,
};

describe("MemberAnswers", () => {
  it("says so when the member joined without applying", () => {
    render(<MemberAnswers name="Asha" answers={empty} />);
    expect(screen.getByText("Joined without applying")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("opens the application answers after approval", () => {
    render(
      <MemberAnswers
        name="Asha"
        answers={{
          activity: "Pilates",
          joinReasons: ["Events access", "First access to drops"],
          sessionPick: "6am",
          gearWish: null,
          approvedOn: "23 Dec 2026",
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "View answers" }));
    expect(screen.getByText("Asha's application")).toBeInTheDocument();
    expect(screen.getByText("Pilates")).toBeInTheDocument();
    expect(
      screen.getByText("Events access, First access to drops"),
    ).toBeInTheDocument();
    expect(screen.getByText("6am")).toBeInTheDocument();
    expect(screen.getByText("Not answered")).toBeInTheDocument();
    expect(screen.getByText(/Approved on 23 Dec 2026/)).toBeInTheDocument();
  });
});
