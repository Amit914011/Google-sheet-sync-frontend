import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { Modal } from "../components/ui/Modal";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/Table";
import { api, getErrorMessage, type IntegrationRecord } from "../lib/api";

const PAGE_SIZE = 20;
const DISPLAY_FIELDS = [
  ["Name", "name"],
  ["Email", "email"],
  ["Phone", "phone"],
  ["Company", "company"],
  ["Address", "address"],
  ["Message", "message"],
] as const;

const displayValue = (value: unknown): string => {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return "—";
};

export function IntegrationRecordTableRow({ item, onView }: { item: IntegrationRecord; onView: (item: IntegrationRecord) => void }) {
  return (
    <TableRow>
      <TableCell><Badge variant="secondary">Integration Record</Badge></TableCell>
      <TableCell>{displayValue(item.fields.name)}</TableCell>
      <TableCell>{displayValue(item.fields.email)}</TableCell>
      <TableCell>{displayValue(item.fields.phone)}</TableCell>
      <TableCell>{displayValue(item.fields.company)}</TableCell>
      <TableCell>{displayValue(item.fields.address)}</TableCell>
      <TableCell>{item.integrationName || "—"}</TableCell>
      <TableCell>{item.sheetName || "—"}</TableCell>
      <TableCell>{item.rowNumber ?? "—"}</TableCell>
      <TableCell><Badge variant="warning">Not verified</Badge></TableCell>
      <TableCell className="whitespace-nowrap text-sm text-gray-500">{new Date(item.createdAt).toLocaleString()}</TableCell>
      <TableCell>
        <Button type="button" variant="outline" size="sm" onClick={() => onView(item)}>View</Button>
      </TableCell>
    </TableRow>
  );
}

export function IntegrationRecordDetails({ item }: { item: IntegrationRecord }) {
  return (
    <div className="max-h-[70vh] space-y-5 overflow-y-auto">
      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-gray-500">Integration</dt><dd className="font-medium">{item.integrationName || "—"}</dd></div>
        <div><dt className="text-gray-500">Spreadsheet ID</dt><dd className="break-all font-medium">{item.spreadsheetId || "—"}</dd></div>
        <div><dt className="text-gray-500">Sheet tab</dt><dd className="font-medium">{item.sheetName || "—"}</dd></div>
        <div><dt className="text-gray-500">Source row</dt><dd className="font-medium">{item.rowNumber ?? "—"}</dd></div>
        <div><dt className="text-gray-500">CRM Lead status</dt><dd className="font-medium">Not verified</dd></div>
        <div><dt className="text-gray-500">Created</dt><dd className="font-medium">{new Date(item.createdAt).toLocaleString()}</dd></div>
        <div><dt className="text-gray-500">Updated</dt><dd className="font-medium">{new Date(item.updatedAt).toLocaleString()}</dd></div>
        {DISPLAY_FIELDS.map(([label, key]) => <div key={key}><dt className="text-gray-500">{label}</dt><dd className="break-words font-medium">{displayValue(item.fields[key])}</dd></div>)}
      </dl>
      <section aria-labelledby="original-fields-title">
        <h3 id="original-fields-title" className="mb-2 text-sm font-semibold">Original sheet fields</h3>
        <dl className="divide-y rounded-md border px-3">
          {Object.entries(item.record).map(([key, value]) => (
            <div key={key} className="grid grid-cols-1 gap-1 py-2 text-sm sm:grid-cols-[minmax(8rem,0.4fr)_1fr]">
              <dt className="break-words text-gray-500">{key}</dt>
              <dd className="break-words text-gray-900">{displayValue(value)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export default function LeadsPage() {
  const [items, setItems] = useState<IntegrationRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<IntegrationRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api.listIntegrationRows({ page, limit: PAGE_SIZE, q: search || undefined })
      .then((result) => {
        if (cancelled) return;
        setItems(Array.isArray(result.items) ? result.items : []);
        setTotal(result.total);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(getErrorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [page, search, retryKey]);

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextSearch = searchDraft.trim();
    setLoadError(null);
    setLoading(true);
    if (nextSearch === search && page === 1) setRetryKey((current) => current + 1);
    else {
      setSearch(nextSearch);
      setPage(1);
    }
  };

  const refresh = () => {
    setLoadError(null);
    setLoading(true);
    setRetryKey((current) => current + 1);
  };

  const changePage = (nextPage: number) => {
    setLoadError(null);
    setLoading(true);
    setPage(nextPage);
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase text-indigo-600">Imported data</p>
          <h2 className="mt-1 text-2xl font-bold text-gray-900">Leads</h2>
          <p className="mt-1 text-sm text-gray-500">Integration Records from connected sources. CRM Lead creation is not verified.</p>
        </div>
        <Button type="button" variant="outline" onClick={refresh} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </header>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Integration Records</CardTitle>
            {!loading && !loadError && <span className="text-sm text-gray-500">{total} records</span>}
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={submitSearch} className="mb-5 flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="integration-record-search">Search records</label>
            <Input
              id="integration-record-search"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder="Search name, email, phone, or company"
              maxLength={100}
            />
            <Button type="submit" variant="outline" disabled={loading}>
              <Search className="mr-2 h-4 w-4" /> Search
            </Button>
          </form>

          {loading ? (
            <div className="space-y-3 py-3" role="status" aria-label="Loading integration records">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {Array.from({ length: 4 }, (_, cell) => <div key={cell} className="h-5 animate-pulse rounded bg-gray-100" />)}
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="py-10 text-center" role="alert">
              <h3 className="font-semibold text-gray-900">Could not load integration records</h3>
              <p className="mt-2 text-sm text-gray-600">{loadError}</p>
              <Button className="mt-4" type="button" variant="outline" onClick={refresh}>
                <RefreshCw className="mr-2 h-4 w-4" /> Try again
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center">
              <h3 className="font-semibold text-gray-900">No imported records</h3>
              <p className="mt-2 text-sm text-gray-500">No IntegrationRow records match this search.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table className="min-w-[1180px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Record type</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Company</TableHead>
                      <TableHead>Address</TableHead>
                      <TableHead>Integration</TableHead>
                      <TableHead>Sheet</TableHead>
                      <TableHead>Row</TableHead>
                      <TableHead>CRM Lead</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <IntegrationRecordTableRow key={item.id} item={item} onView={setSelected} />
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <span className="text-sm text-gray-500">Page {page} of {totalPages}</span>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => changePage(page - 1)}>
                    <ChevronLeft className="mr-1 h-4 w-4" /> Previous
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => changePage(page + 1)}>
                    Next <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Modal isOpen={selected !== null} onClose={() => setSelected(null)} title="Integration Record">
        {selected && <IntegrationRecordDetails item={selected} />}
      </Modal>
    </div>
  );
}
