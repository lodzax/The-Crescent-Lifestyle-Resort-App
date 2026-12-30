// Company details, VAT rate and exchange rates configured under Admin > Settings
import { CustomCurrency } from './currencies';

export interface CompanySettings {
  id: 'company';
  name: string;
  address: string;
  phone: string;
  email: string;
  vatNumber: string;
  tinNumber: string;
  vatRate: number; // percent, e.g. 15.5
  pricesIncludeVat: boolean; // when false, no VAT is charged or shown
  zarRate: number; // South African Rand per 1 USD
  bwpRate: number; // Botswana Pula per 1 USD; 0 until an administrator sets it
  currencies?: CustomCurrency[]; // other currencies added under Settings
}

export const DEFAULT_COMPANY: CompanySettings = {
  id: 'company', name: 'The Crescent Lifestyle', address: '', phone: '', email: '', vatNumber: '', tinNumber: '',
  vatRate: 15.5, pricesIncludeVat: false, zarRate: 18.2, bwpRate: 0, currencies: [],
};

export type CompanyTextField = 'name' | 'address' | 'phone' | 'email' | 'vatNumber' | 'tinNumber';
export type CompanyRateField = 'vatRate' | 'zarRate' | 'bwpRate';

export const COMPANY_FIELD_LIMITS: Record<CompanyTextField, number> = {
  name: 120, address: 300, phone: 60, email: 190, vatNumber: 40, tinNumber: 40,
};

export const COMPANY_RATE_LIMITS: Record<CompanyRateField, { min: number; max: number }> = {
  vatRate: { min: 0, max: 100 },
  zarRate: { min: 0.0001, max: 100000 },
  bwpRate: { min: 0, max: 100000 },
};

export const isValidRate = (key: CompanyRateField, value: unknown): boolean =>
  typeof value === 'number' && value >= COMPANY_RATE_LIMITS[key].min && value <= COMPANY_RATE_LIMITS[key].max;

// The lines under the company name, leaving out anything not filled in
export function companyLines(c: CompanySettings): string[] {
  const join = (parts: (string | false)[]) => parts.filter(Boolean).join(' | ');
  return [
    ...c.address.split('\n').map(l => l.trim()),
    join([!!c.phone && `Tel: ${c.phone}`, !!c.email && `Email: ${c.email}`]),
    join([!!c.vatNumber && `VAT No: ${c.vatNumber}`, !!c.tinNumber && `TIN: ${c.tinNumber}`]),
  ].filter(Boolean);
}
