import { Card } from "../../components/ui/Card";
import { PageHeader } from "../../components/ui/PageHeader";

export default function ResearchPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Research"
        description="Read-only area: aggregate figures only, no identifiable patient data."
      />

      <Card>
        <h2 className="mb-2 text-base font-semibold text-matcha-950">
          Medication name normalization (Synthea import)
        </h2>
        <p className="mb-3 text-sm text-matcha-900/75">
          Measured on the 71 distinct medications imported from synthetic Synthea patients.
          This is coverage, not accuracy: it shows how many names could be linked to a
          reference code, not whether the link is correct.
        </p>
        <ul className="space-y-1 text-sm text-matcha-950">
          <li>56 of 71 matched to one RxNorm ingredient (79%)</li>
          <li>13 of 71 multi-ingredient, name normalized without a single code</li>
          <li>2 of 71 not resolved</li>
        </ul>
      </Card>

      <Card>
        <h2 className="mb-2 text-base font-semibold text-matcha-950">Other evaluation metrics</h2>
        <p className="text-sm text-matcha-900/75">
          Not yet measured. Results will appear here only after they have been
          actually measured.
        </p>
      </Card>

      <Card>
        <h2 className="mb-2 text-base font-semibold text-matcha-950">Anonymized export</h2>
        <p className="text-sm text-matcha-900/75">Coming in the next step.</p>
      </Card>
    </div>
  );
}