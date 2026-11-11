import type { ExtrudeOperation } from "../core/doc/types";

export const OPERATION_LABELS: Record<ExtrudeOperation, string> = {
  new: "new body",
  join: "join",
  cut: "cut",
  intersect: "intersect",
};

interface OperationRowProps {
  value: ExtrudeOperation;
  onChange: (operation: ExtrudeOperation) => void;
  /** Cut/intersect need a body; the other two remain available. */
  hasBase: boolean;
  /**
   * A new feature with no body cannot join either. An existing feature keeps
   * join enabled so a lost base surfaces its error instead of being rewritten.
   */
  canJoin?: boolean;
  /** Test id prefix; the option id is `${prefix}-${operation}`. */
  testIdPrefix: string;
}

/** The one four-operation segmented row from BOOLEANS.md. */
export function OperationRow({
  value,
  onChange,
  hasBase,
  canJoin = true,
  testIdPrefix,
}: OperationRowProps) {
  const options: ExtrudeOperation[] = ["new", "join", "cut", "intersect"];
  return (
    <div className="seg" role="group" aria-label="Operation">
      {options.map((operation) => {
        const blocked =
          !hasBase &&
          (operation === "cut" ||
            operation === "intersect" ||
            (operation === "join" && !canJoin));
        return (
          <button
            key={operation}
            className={`seg-option${value === operation ? " is-active" : ""}`}
            type="button"
            disabled={blocked}
            aria-pressed={value === operation}
            title={
              blocked
                ? operation === "join"
                  ? "join needs a body"
                  : "cut and intersect need a body"
                : undefined
            }
            onClick={() => onChange(operation)}
            data-testid={`${testIdPrefix}-${operation}`}
          >
            {OPERATION_LABELS[operation]}
          </button>
        );
      })}
    </div>
  );
}
