"use client";

export type CancellationCharge = {
  mode: "NONE" | "FIXED";
  amount?: number;
};

const quickAmounts = [50, 100, 150, 200];

export function CancellationChargePicker({
  value,
  onChange,
  disabled = false,
}: {
  value: CancellationCharge;
  onChange: (value: CancellationCharge) => void;
  disabled?: boolean;
}) {
  return (
    <div className="record-form">
      <label>
        Cancellation charge
        <select
          value={value.mode}
          disabled={disabled}
          onChange={(event) => {
            const mode = event.target.value as CancellationCharge["mode"];
            onChange({
              mode,
              amount: mode === "FIXED" ? (value.amount ?? 50) : undefined,
            });
          }}
        >
          <option value="NONE">No charge</option>
          <option value="FIXED">Deduct a fixed amount</option>
        </select>
      </label>
      {value.mode === "FIXED" && (
        <div>
          <div
            className="finance-button-row"
            aria-label="Quick cancellation charges"
          >
            {quickAmounts.map((amount) => (
              <button
                key={amount}
                type="button"
                className="button button-secondary"
                aria-pressed={value.amount === amount}
                disabled={disabled}
                onClick={() => onChange({ mode: "FIXED", amount })}
              >
                ₹{amount}
              </button>
            ))}
          </div>
          <label>
            Other amount
            <input
              type="number"
              min="0"
              step="0.01"
              value={value.amount ?? ""}
              disabled={disabled}
              onChange={(event) =>
                onChange({
                  mode: "FIXED",
                  amount:
                    event.target.value === ""
                      ? undefined
                      : Number(event.target.value),
                })
              }
            />
          </label>
        </div>
      )}
    </div>
  );
}
