import React from 'react';
import { CompanySettings, companyLines } from '../company';

export default function CompanyDetails({ company, className }: { company: CompanySettings; className?: string }) {
  const lines = companyLines(company);
  if (lines.length === 0) return null;
  return (
    <p className={className} data-testid="company-details">
      {lines.map((line, i) => <span key={i} className="block">{line}</span>)}
    </p>
  );
}
