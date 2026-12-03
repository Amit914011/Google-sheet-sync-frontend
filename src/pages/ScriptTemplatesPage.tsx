
import { useState, useEffect, useCallback } from "react";
import { api, getErrorMessage } from "../lib/api";
import { Button } from "../components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Code } from "../components/ui/Code";
import { useNavigate } from "react-router-dom";
import { FileCode, AlertTriangle, Copy, Sheet, Workflow } from "lucide-react";
import { useToast } from "../components/ui/ToastProvider";

interface Integration {
  integrationId: string;
  name?: string | null;
  sheetName?: string | null;
  headerRow?: number | null;
  status?: string | null;
  leadSource?: string | null;
}

/** Make a value safe to place inside a JS block comment. */
function toCommentText(value: string): string {
  return value.replace(/\*\//g, "* /").replace(/[\r\n]+/g, " ");
}

export default function ScriptTemplatesPage() {
  const { success, error } = useToast();
  const navigate = useNavigate();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [script, setScript] = useState("");
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [copying, setCopying] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const loadIntegrations = useCallback(async () => {
    setLoading(true);
    setLoadError(false);

    try {
      const response = await api.listIntegrations({
        page: 1,
        limit: 100,
      });

      const receivedItems: unknown = response?.items;

      const safeItems = Array.isArray(receivedItems)
        ? receivedItems.filter(
            (item): item is Integration =>
              item !== null &&
              typeof item === "object" &&
              typeof item.integrationId === "string" &&
              item.integrationId.length > 0
          )
        : [];

      setIntegrations(safeItems);

      // Clear a selection if it no longer exists in the response.
      setSelectedId((currentId) =>
        currentId &&
        safeItems.some((item) => item.integrationId === currentId)
          ? currentId
          : null
      );

      if (safeItems.length === 0) {
        setScript("");
      }
    } catch (err) {
      setIntegrations([]);
      setSelectedId(null);
      setScript("");
      setLoadError(true);
      error("Failed to load integrations", getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [error]);

  useEffect(() => {
    void loadIntegrations();
  }, [loadIntegrations]);

  const selectedIntegration =
    integrations.find((item) => item.integrationId === selectedId) ?? null;

  const generate = async () => {
    if (!selectedIntegration) {
      error("Please select a valid integration");
      return;
    }

    setGenerating(true);

    try {
      const integrationName =
        selectedIntegration.name?.trim() || "Unnamed Integration";

      const sheetName =
        selectedIntegration.sheetName?.trim() || "Sheet1";

      const headerRow =
        Number.isInteger(selectedIntegration.headerRow) &&
        (selectedIntegration.headerRow as number) >= 1
          ? (selectedIntegration.headerRow as number)
          : 1;

      // Escape values before inserting them into JavaScript source.
      const safeSheetName = JSON.stringify(sheetName);
      const safeIntegrationId = JSON.stringify(selectedIntegration.integrationId);
      const commentName = toCommentText(integrationName);

      const template = `/**
 * Google Apps Script template for ${commentName}
 *
 * IMPORTANT:
 * 1. In Project Settings > Script Properties add WEBHOOK_URL and INTEGRATION_TOKEN.
 *    Never paste the token into this source file.
 * 2. Run installTrigger() once to create an installable edit trigger.
 *    A simple onEdit trigger cannot call UrlFetchApp, so it is not used here.
 * 3. Set WEBHOOK_URL to your backend's POST /api/v1/ingestion/rows URL.
 *    This endpoint accepts the payload and Bearer authorization below.
 * 4. Test with non-production data first.
 */

const INTEGRATION_ID = ${safeIntegrationId};
const SHEET_NAME = ${safeSheetName};
const HEADER_ROW = ${headerRow};

function getConfig_() {
  const props = PropertiesService.getScriptProperties();
  const webhookUrl = props.getProperty("WEBHOOK_URL");
  const token = props.getProperty("INTEGRATION_TOKEN");

  if (!webhookUrl || !token) {
    throw new Error("Set WEBHOOK_URL and INTEGRATION_TOKEN in Script Properties.");
  }

  return { webhookUrl: webhookUrl, token: token };
}

function installTrigger() {
  const existing = ScriptApp.getProjectTriggers().some(function (trigger) {
    return trigger.getHandlerFunction() === "handleEdit";
  });

  if (!existing) {
    ScriptApp.newTrigger("handleEdit")
      .forSpreadsheet(SpreadsheetApp.getActive())
      .onEdit()
      .create();
  }
}

function handleEdit(e) {
  if (!e || !e.range) {
    return;
  }

  const sheet = e.range.getSheet();
  const row = e.range.getRow();

  if (sheet.getName() !== SHEET_NAME || row <= HEADER_ROW) {
    return;
  }

  const config = getConfig_();
  const lastColumn = sheet.getLastColumn();

  if (lastColumn < 1) {
    return;
  }

  const headers = sheet.getRange(HEADER_ROW, 1, 1, lastColumn).getDisplayValues()[0];
  const rowValues = sheet.getRange(row, 1, 1, lastColumn).getValues()[0];

  const record = {};

  headers.forEach(function (header, index) {
    const key = String(header || "").trim();

    if (key) {
      record[key] = rowValues[index];
    }
  });

  const payload = {
    integrationId: INTEGRATION_ID,
    sheetName: SHEET_NAME,
    rowNumber: row,
    record: record
  };

  try {
    const response = UrlFetchApp.fetch(config.webhookUrl, {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + config.token },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    const statusCode = response.getResponseCode();

    if (statusCode < 200 || statusCode >= 300) {
      console.error("Webhook failed with HTTP status " + statusCode);
    }
  } catch (err) {
    console.error("Webhook request error: " + err);
  }
}
`;

      setScript(template);
      success("Template generated successfully");
    } catch (err) {
      error("Failed to generate template", getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const copy = async () => {
    if (!script) {
      error("Generate a script before copying");
      return;
    }

    setCopying(true);

    try {
      await navigator.clipboard.writeText(script);
      success("Script copied to clipboard");
    } catch {
      error(
        "Copy failed",
        "Clipboard access was blocked. Select and copy the script manually."
      );
    } finally {
      setCopying(false);
    }
  };

  const clearSelection = () => {
    setScript("");
    setSelectedId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Script Templates
          </h2>
          <p className="mt-1 text-gray-500">
            Generate Google Apps Script templates.
          </p>
        </div>

        <Button onClick={() => navigate("/integrations/create")}>
          <FileCode className="mr-2 h-4 w-4" />
          Create Integration
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Select Integration</CardTitle>
            <CardDescription>
              Choose an integration for your script.
            </CardDescription>
          </CardHeader>

          <CardContent>
            {loading ? (
              <div className="p-4 text-center text-sm text-gray-500">
                Loading integrations...
              </div>
            ) : loadError ? (
              <div className="space-y-3 p-4 text-center">
                <p className="text-sm text-red-600">
                  Could not load integrations.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void loadIntegrations()}
                >
                  Retry
                </Button>
              </div>
            ) : integrations.length === 0 ? (
              <div className="space-y-3 p-4 text-center">
                <p className="text-sm text-gray-500">
                  No integrations found.
                </p>
                <Button
                  size="sm"
                  onClick={() => navigate("/integrations/create")}
                >
                  <FileCode className="mr-2 h-4 w-4" />
                  Create Integration
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {integrations.map((integration) => {
                  const id = integration.integrationId;
                  const name =
                    integration.name?.trim() || "Unnamed Integration";
                  const SourceIcon = integration.leadSource === "google_sheets" ? Sheet : Workflow;

                  return (
                    <Button
                      key={id}
                      variant={selectedId === id ? "default" : "outline"}
                      size="md"
                      aria-pressed={selectedId === id}
                      onClick={() => {
                        setSelectedId(id);
                        setScript("");
                      }}
                      className={`integration-choice w-full justify-between text-left ${selectedId === id ? "is-selected" : ""}`}
                    >
                      <span className="integration-choice-main">
                        <span className="integration-choice-icon"><SourceIcon size={16} /></span>
                        <span className="integration-choice-copy"><span className="integration-choice-name truncate">{name}</span><span className="integration-choice-source">{integration.leadSource?.replaceAll("_", " ") || "Integration"}</span></span>
                      </span>
                      <Badge variant={selectedId === id ? "default" : "secondary"} className="integration-choice-id">{id.slice(-8)}</Badge>
                    </Button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Generated Script</CardTitle>
            <CardDescription>
              Review the template before deploying it to Google Apps Script.
            </CardDescription>
          </CardHeader>

          <CardContent>
            {selectedIntegration ? (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-medium uppercase text-gray-500">
                    apps-script.gs
                  </span>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void generate()}
                      disabled={generating || loading}
                    >
                      <FileCode className="mr-1 h-3 w-3" />
                      {generating ? "Generating..." : "Generate"}
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void copy()}
                      disabled={!script || copying}
                    >
                      <Copy className="mr-1 h-3 w-3" />
                      {copying ? "Copying..." : "Copy"}
                    </Button>

                    <Button
                      variant="danger"
                      size="sm"
                      onClick={clearSelection}
                      disabled={generating || copying}
                    >
                      Clear
                    </Button>
                  </div>
                </div>

                {script ? (
                  <Code>{script}</Code>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-200 py-12 text-center">
                    <FileCode className="mb-3 h-10 w-10 text-gray-300" />
                    <h3 className="text-lg font-semibold text-gray-900">
                      Ready to generate
                    </h3>
                    <p className="mt-2 text-gray-500">
                      Generate a script for{" "}
                      {selectedIntegration.name || "this integration"}.
                    </p>
                    <Button
                      className="mt-4"
                      onClick={() => void generate()}
                      disabled={generating}
                    >
                      Generate Script
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-200 py-16 text-center">
                <AlertTriangle className="mb-3 h-10 w-10 text-gray-300" />
                <h3 className="text-lg font-semibold text-gray-900">
                  Select an integration
                </h3>
                <p className="mt-2 text-gray-500">
                  Choose an integration to generate its script.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Security Notes</CardTitle>
        </CardHeader>

        <CardContent className="space-y-3">
          <p className="text-sm text-gray-600">
            <strong>Template only.</strong> Review and test before deploying.
            The generated script does not automatically configure your
            integration or backend.
          </p>

          <ul className="list-inside list-disc space-y-2 text-sm text-gray-600">
            <li>
              Store the webhook URL and token in Apps Script Project Settings
              under Script Properties.
            </li>
            <li>
              Sheet editors may be able to access or alter script settings.
              Restrict project access and rotate exposed tokens.
            </li>
            <li>
              Set WEBHOOK_URL to your deployed backend base URL plus
              /api/v1/ingestion/rows. The project backend accepts this script's
              Bearer token and row payload at that path.
            </li>
            <li>
              Apps Script requires authorization to access spreadsheets and
              make external HTTP requests.
            </li>
            <li>
              An installable edit trigger may be needed depending on how the
              script is configured and deployed.
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
