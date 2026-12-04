import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "./../lib/api";
import { TokenModal } from "../components/TokenModal";
import { useToast } from "../components/ui/ToastProvider";

interface FieldMapping {
  sheetColumn: string;
  leadField: string;
}

interface IntegrationForm {
  name: string;
  description: string;
  leadSource: string;
  sheetName: string;
  spreadsheetId: string;
  dataRange: string;
  googleCredentialRef: string;
  headerRow: number;
  fieldMappings: FieldMapping[];
  assignment: {
    type: string;
    rule: string;
  };
  syncPolicy: {
    policy: string;
    pollingIntervalMinutes: number;
  };
}

function isFieldMappingArray(value: unknown): value is FieldMapping[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item: unknown) =>
        typeof item === "object" &&
        item !== null &&
        "sheetColumn" in item &&
        typeof item.sheetColumn === "string" &&
        "leadField" in item &&
        typeof item.leadField === "string",
    )
  );
}

export default function CreateIntegrationPage() {
  const [form, setForm] = useState<IntegrationForm>({
    name: "",
    description: "",
    leadSource: "website",
    sheetName: "",
    spreadsheetId: "",
    dataRange: "",
    googleCredentialRef: "",
    headerRow: 1,
    fieldMappings: [],
    assignment: {
      type: "configured",
      rule: "",
    },
    syncPolicy: {
      policy: "newrows",
      pollingIntervalMinutes: 5,
    },
  });

  const [fieldMappingsText, setFieldMappingsText] = useState("[]");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdToken, setCreatedToken] = useState<string | null>(null);

  const { success, warning, error } = useToast();
  const navigate = useNavigate();

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => {
    const { name, value } = e.target;

    if (name === "name" || name === "description" || name === "leadSource" || name === "sheetName" || name === "spreadsheetId" || name === "dataRange" || name === "googleCredentialRef") {
      setForm((prev) => ({
        ...prev,
        [name]: value,
      }));
    }
  };

  const handleNestedChange = (
    section: "assignment" | "syncPolicy",
    field: "type" | "rule" | "policy" | "pollingIntervalMinutes",
    value: string | number,
  ) => {
    setForm((prev) => {
      if (section === "assignment") {
        if (field !== "type" && field !== "rule") return prev;

        return {
          ...prev,
          assignment: {
            ...prev.assignment,
            [field]: value as string,
          },
        };
      }

      if (field === "pollingIntervalMinutes") {
        return {
          ...prev,
          syncPolicy: {
            ...prev.syncPolicy,
            pollingIntervalMinutes: Number(value),
          },
        };
      }

      if (field === "policy") {
        return {
          ...prev,
          syncPolicy: {
            ...prev.syncPolicy,
            policy: String(value),
          },
        };
      }

      return prev;
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!form.name.trim()) {
      error("Validation error", "Integration name is required.");
      return;
    }

    if (!form.sheetName.trim()) {
      error("Validation error", "Google Sheet name is required.");
      return;
    }

    if (!Number.isInteger(form.headerRow) || form.headerRow < 1) {
      error("Validation error", "Header row must be a whole number greater than 0.");
      return;
    }

    if (
      !Number.isFinite(form.syncPolicy.pollingIntervalMinutes) ||
      form.syncPolicy.pollingIntervalMinutes < 5 ||
      form.syncPolicy.pollingIntervalMinutes > 1440
    ) {
      error(
        "Validation error",
        "Polling interval must be between 5 and 1440 minutes.",
      );
      return;
    }

    if (form.assignment.type === "configured" && !form.assignment.rule.trim()) {
      error("Validation error", "Assignment rule is required for configured assignments.");
      return;
    }

    let fieldMappings: FieldMapping[];

    try {
      const parsed: unknown = JSON.parse(fieldMappingsText);

      if (!isFieldMappingArray(parsed)) {
        error(
          "Invalid field mappings",
          'Enter a JSON array where each item has string properties "sheetColumn" and "leadField".',
        );
        return;
      }

      fieldMappings = parsed;

      if (fieldMappings.length === 0) {
        error("Invalid field mappings", "Add at least one field mapping.");
        return;
      }

      if (
        fieldMappings.some(
          (mapping) =>
            !mapping.sheetColumn.trim() || !mapping.leadField.trim(),
        )
      ) {
        error(
          "Invalid field mappings",
          '"sheetColumn" and "leadField" cannot be empty.',
        );
        return;
      }
    } catch {
      error(
        "Invalid field mappings",
        "Please enter valid JSON for field mappings.",
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const created = await api.createIntegration({
        name: form.name.trim(),
        description: form.description.trim(),
        leadSource: form.leadSource,
        sheetName: form.sheetName.trim(),
        headerRow: form.headerRow,
        fieldMappings,
        assignment: {
          type: form.assignment.type,
          rule: form.assignment.type === "configured" ? form.assignment.rule.trim() : "",
        },
        syncPolicy: form.syncPolicy,
        spreadsheetId: form.spreadsheetId.trim() || undefined,
        dataRange: form.dataRange.trim() || undefined,
        googleCredentialRef: form.googleCredentialRef.trim() || undefined,
      });

      success("Integration created successfully");
      if (created.auditWarning) {
        warning("Integration created with an audit warning", created.auditWarning);
      }
      // The token is shown only once by the backend; display it before leaving.
      setCreatedToken(created.token);
    } catch (err: unknown) {
      error("Failed to create integration", getErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-4xl p-6">
      <div className="mb-6">
        <Link
          to="/integrations"
          className="text-sm text-blue-600 hover:underline"
        >
          &larr; Back to Integrations
        </Link>

        <h1 className="mt-4 text-2xl font-semibold">Create Integration</h1>

        <p className="mt-2 text-sm text-gray-500">
          Configure your Google Sheets integration and synchronization settings.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="space-y-4 rounded-lg border p-5">
          <h2 className="text-lg font-medium">Basic Information</h2>

          <div>
            <label htmlFor="spreadsheetId" className="mb-1 block text-sm font-medium">Spreadsheet ID</label>
            <input id="spreadsheetId" name="spreadsheetId" value={form.spreadsheetId} onChange={handleChange} disabled={isSubmitting} placeholder="Google spreadsheet ID" className="w-full rounded-md border px-3 py-2" />
            <p className="mt-1 text-xs text-gray-500">Stored as configuration only; credentials are never entered here.</p>
          </div>

          <div>
            <label htmlFor="dataRange" className="mb-1 block text-sm font-medium">Data range (optional)</label>
            <input id="dataRange" name="dataRange" value={form.dataRange} onChange={handleChange} disabled={isSubmitting} placeholder="Leads" className="w-full rounded-md border px-3 py-2" />
          </div>

          <div>
            <label htmlFor="googleCredentialRef" className="mb-1 block text-sm font-medium">Credential reference (optional)</label>
            <input id="googleCredentialRef" name="googleCredentialRef" value={form.googleCredentialRef} onChange={handleChange} disabled={isSubmitting} placeholder="Configured server-side reference" className="w-full rounded-md border px-3 py-2" />
          </div>

          <div>
            <label htmlFor="name" className="mb-1 block text-sm font-medium">
              Integration Name *
            </label>
            <input
              id="name"
              name="name"
              value={form.name}
              onChange={handleChange}
              required
              disabled={isSubmitting}
              placeholder="e.g. Website Lead Integration"
              className="w-full rounded-md border px-3 py-2"
            />
          </div>

          <div>
            <label
              htmlFor="description"
              className="mb-1 block text-sm font-medium"
            >
              Description
            </label>
            <textarea
              id="description"
              name="description"
              value={form.description}
              onChange={handleChange}
              disabled={isSubmitting}
              rows={3}
              placeholder="Describe this integration"
              className="w-full rounded-md border px-3 py-2"
            />
          </div>

          <div>
            <label
              htmlFor="leadSource"
              className="mb-1 block text-sm font-medium"
            >
              Lead Source
            </label>
            <select
              id="leadSource"
              name="leadSource"
              value={form.leadSource}
              onChange={handleChange}
              disabled={isSubmitting}
              className="w-full rounded-md border px-3 py-2"
            >
              <option value="website">Website</option>
              <option value="google_sheets">Google Sheets</option>
            </select>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border p-5">
          <h2 className="text-lg font-medium">Google Sheets Settings</h2>

          <div>
            <label
              htmlFor="sheetName"
              className="mb-1 block text-sm font-medium"
            >
              Sheet Name *
            </label>
            <input
              id="sheetName"
              name="sheetName"
              value={form.sheetName}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, sheetName: e.target.value }))
              }
              required
              disabled={isSubmitting}
              placeholder="e.g. Leads"
              className="w-full rounded-md border px-3 py-2"
            />
          </div>

          <div>
            <label
              htmlFor="headerRow"
              className="mb-1 block text-sm font-medium"
            >
              Header Row
            </label>
            <input
              id="headerRow"
              type="number"
              min={1}
              step={1}
              value={form.headerRow}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  headerRow: e.target.value === "" ? 0 : Number(e.target.value),
                }))
              }
              disabled={isSubmitting}
              className="w-full rounded-md border px-3 py-2"
            />
          </div>

          <div>
            <label
              htmlFor="fieldMappings"
              className="mb-1 block text-sm font-medium"
            >
              Field Mappings (JSON array)
            </label>
            <textarea
              id="fieldMappings"
              value={fieldMappingsText}
              onChange={(e) => setFieldMappingsText(e.target.value)}
              disabled={isSubmitting}
              rows={7}
              spellCheck={false}
              className="w-full rounded-md border px-3 py-2 font-mono text-sm"
              placeholder={'[\n  {\n    "sheetColumn": "Name",\n    "leadField": "name"\n  }\n]'}
            />
            <p className="mt-1 text-xs text-gray-500">
              Each mapping needs a sheet column name and a lead field. Supported lead
              fields: name, email, phone, company, address, message, source, external_record_id.
            </p>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border p-5">
          <h2 className="text-lg font-medium">Lead Assignment</h2>

          <div>
            <label
              htmlFor="assignmentType"
              className="mb-1 block text-sm font-medium"
            >
              Assignment Type
            </label>
            <select
              id="assignmentType"
              value={form.assignment.type}
              onChange={(e) =>
                handleNestedChange("assignment", "type", e.target.value)
              }
              disabled={isSubmitting}
              className="w-full rounded-md border px-3 py-2"
            >
              <option value="configured">Configured</option>
              <option value="unassigned">Unassigned</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="assignmentRule"
              className="mb-1 block text-sm font-medium"
            >
              Assignment Rule
            </label>
            <input
              id="assignmentRule"
              value={form.assignment.rule}
              onChange={(e) =>
                handleNestedChange("assignment", "rule", e.target.value)
              }
              placeholder="Enter assignment rule"
              disabled={isSubmitting || form.assignment.type === "unassigned"}
              className="w-full rounded-md border px-3 py-2"
            />
          </div>
        </section>

        <section className="space-y-4 rounded-lg border p-5">
          <h2 className="text-lg font-medium">Synchronization Policy</h2>

          <div>
            <label
              htmlFor="syncPolicy"
              className="mb-1 block text-sm font-medium"
            >
              Sync Policy
            </label>
            <select
              id="syncPolicy"
              value={form.syncPolicy.policy}
              onChange={(e) =>
                handleNestedChange("syncPolicy", "policy", e.target.value)
              }
              disabled={isSubmitting}
              className="w-full rounded-md border px-3 py-2"
            >
              <option value="newrows">New Rows</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="pollingIntervalMinutes"
              className="mb-1 block text-sm font-medium"
            >
              Polling Interval (minutes)
            </label>
            <input
              id="pollingIntervalMinutes"
              type="number"
              min={5}
              max={1440}
              step={1}
              value={form.syncPolicy.pollingIntervalMinutes}
              onChange={(e) =>
                handleNestedChange(
                  "syncPolicy",
                  "pollingIntervalMinutes",
                  e.target.value === "" ? 0 : Number(e.target.value),
                )
              }
              disabled={isSubmitting}
              className="w-full rounded-md border px-3 py-2"
            />
          </div>
        </section>

        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate("/integrations")}
            disabled={isSubmitting}
            className="rounded-md border px-4 py-2"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-md bg-blue-600 px-4 py-2 text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Creating..." : "Create Integration"}
          </button>
        </div>
      </form>

      <TokenModal
        token={createdToken}
        title="Integration created"
        onClose={() => {
          setCreatedToken(null);
          navigate("/integrations");
        }}
      />
    </main>
  );
}
