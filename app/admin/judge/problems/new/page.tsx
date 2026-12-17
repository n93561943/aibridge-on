import type { Metadata } from "next";

import { emptyProblem, ProblemForm } from "../problem-form";

export const metadata: Metadata = { title: "새 문제" };

export default function NewProblemPage() {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">새 문제</h2>
      <ProblemForm id={null} initial={emptyProblem} />
    </div>
  );
}
