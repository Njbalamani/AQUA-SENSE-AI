import { Field, Input } from "./ui";
import { QUALITY_FEATURES } from "../lib/constants";

export function FeatureFields({
  values,
  onChange,
}: {
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  return (
    <>
      {QUALITY_FEATURES.map((feature) => (
        <Field key={feature.key} label={feature.label} hint="Leave blank to impute the training median.">
          <Input
            type="number"
            step="any"
            value={values[feature.key] ?? ""}
            onChange={(event) => onChange(feature.key, event.target.value)}
            placeholder="—"
          />
        </Field>
      ))}
    </>
  );
}

export function featuresPayload(values: Record<string, string>) {
  const payload: Record<string, number> = {};
  for (const feature of QUALITY_FEATURES) {
    const raw = values[feature.key];
    if (raw === undefined || raw === null || raw === "") continue;
    const num = Number(raw);
    if (Number.isFinite(num)) payload[feature.modelKey] = num;
  }
  return payload;
}

export function emptyFeatureValues(): Record<string, string> {
  const values: Record<string, string> = {};
  for (const feature of QUALITY_FEATURES) values[feature.key] = "";
  return values;
}
