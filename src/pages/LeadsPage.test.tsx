import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IntegrationRecordDetails, IntegrationRecordTableRow } from "./LeadsPage";
import type { IntegrationRecord } from "../lib/api";

const sampleRecord: IntegrationRecord = {
  id: "row-3",
  recordType: "integration_record",
  crmLeadStatus: "not_verified",
  integrationId: "int_sample",
  integrationName: "Website Leads Sheet",
  sheetName: "Leads",
  rowNumber: 3,
  fields: {
    name: "amit",
    email: "amit@gmial.com",
    phone: "9876543212",
    company: "tech",
    address: "Lucknow",
    message: "New Lead",
  },
  record: {
    Name: "amit",
    Email: "amit@gmial.com",
    Number: "9876543212",
    Company: "tech",
    Address: "Lucknow",
    Note: "New Lead",
  },
  createdAt: "2026-12-04T10:00:00.000Z",
  updatedAt: "2026-12-04T10:00:00.000Z",
};

describe("Leads page record row", () => {
  it("renders mapped sample values and does not claim CRM Lead creation", () => {
    const markup = renderToStaticMarkup(createElement(IntegrationRecordTableRow, { item: sampleRecord, onView: () => undefined }));
    for (const value of ["amit", "amit@gmial.com", "9876543212", "tech", "Lucknow", "Website Leads Sheet", "Leads"]) {
      expect(markup).toContain(value);
    }
    expect(markup).toContain("Integration Record");
    expect(markup).toContain("Not verified");
    expect(markup).not.toContain("CRM Lead Created");
  });

  it("renders an em dash for missing optional mapped fields", () => {
    const record = { ...sampleRecord, fields: { name: "amit" } };
    const markup = renderToStaticMarkup(createElement(IntegrationRecordTableRow, { item: record, onView: () => undefined }));
    expect(markup).toContain("amit");
    expect((markup.match(/—/g) ?? []).length).toBeGreaterThan(0);
  });

  it("shows address and note in the detail view", () => {
    const markup = renderToStaticMarkup(createElement(IntegrationRecordDetails, { item: sampleRecord }));
    expect(markup).toContain("Address");
    expect(markup).toContain("Lucknow");
    expect(markup).toContain("Message");
    expect(markup).toContain("New Lead");
    expect(markup).toContain("Not verified");
  });
});
