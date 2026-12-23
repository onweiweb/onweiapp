"use client";

import { useState } from "react";
import { AdminButton, AdminDialog } from "../_components/ui";

export interface MemberAnswersView {
  activity: string | null;
  joinReasons: string[];
  sessionPick: string | null;
  gearWish: string | null;
  /** India date they were approved, already formatted. */
  approvedOn: string | null;
}

/** True when the member filled in the Insider application. */
export function hasAnswers(answers: MemberAnswersView): boolean {
  return Boolean(
    answers.activity ||
    answers.joinReasons.length ||
    answers.sessionPick ||
    answers.gearWish,
  );
}

/**
 * Insiders > Members: the answers someone gave when they applied, in a
 * pop-up, so staff can still read them after approving (client, 2026-12-23).
 */
export function MemberAnswers({
  name,
  answers,
}: {
  name: string;
  answers: MemberAnswersView;
}) {
  const [open, setOpen] = useState(false);
  if (!hasAnswers(answers)) {
    return (
      <span className="text-sm text-onwei-blue/50">
        Joined without applying
      </span>
    );
  }
  // The questions as the Insiders page asks them.
  const rows: [string, string][] = [
    ["What fitness activity do you do?", answers.activity ?? "Not answered"],
    [
      "Why do you want to join Insiders?",
      answers.joinReasons.join(", ") || "Not answered",
    ],
    [
      "What's your move? Pick your session",
      answers.sessionPick ?? "Not picked",
    ],
    [
      "What is something in gear you wish existed?",
      answers.gearWish ?? "Not answered",
    ],
  ];
  return (
    <>
      <AdminButton
        type="button"
        variant="secondary"
        onClick={() => setOpen(true)}
      >
        View answers
      </AdminButton>
      <AdminDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`${name}'s application`}
        description={
          answers.approvedOn
            ? `What they told us when they applied. Approved on ${answers.approvedOn}.`
            : "What they told us when they applied."
        }
      >
        <dl className="flex flex-col gap-4">
          {rows.map(([question, answer]) => (
            <div key={question} className="flex flex-col gap-1">
              <dt className="text-sm text-onwei-blue/70">{question}</dt>
              <dd className="whitespace-pre-wrap text-onwei-blue">{answer}</dd>
            </div>
          ))}
        </dl>
      </AdminDialog>
    </>
  );
}
