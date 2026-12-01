import { MeasureField } from "./MeasureField";

interface AngleFieldProps {
  label: string;
  value: number;
  signed?: boolean;
  onChange: (degrees: number) => void;
  onEnd?: () => void;
  testId: string;
  ariaLabel: string;
}

export function AngleField({
  label,
  value,
  signed,
  onChange,
  onEnd,
  testId,
  ariaLabel,
}: AngleFieldProps) {
  return (
    <>
      <MeasureField
        label={label}
        value={value}
        min={signed ? -360 : 1}
        max={360}
        step={1}
        numberStep="any"
        unit="°"
        onChange={onChange}
        onEnd={onEnd}
        testId={testId}
        ariaLabel={ariaLabel}
        sliderAriaLabel={`Adjust ${label}`}
      />
      <div className="feature-row">
        <span className="detail-key">preset</span>
        <span className="sc-chip-row">
          {[90, 180, 270, 360].map((magnitude) => {
            const degrees = signed && value < 0 ? -magnitude : magnitude;
            return (
              <button
                key={magnitude}
                className={`sc-chip${value === degrees ? " is-active" : ""}`}
                type="button"
                onClick={() => onChange(degrees)}
                aria-pressed={value === degrees}
                data-testid={`${testId}-${magnitude}`}
              >
                {degrees}°
              </button>
            );
          })}
        </span>
      </div>
    </>
  );
}
