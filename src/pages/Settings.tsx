
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { call } from '../api/client';

type SettingsValues = {
  BusinessName: string;
  BusinessAddress: string;
  BusinessPhone: string;
  BIN: string;
  InvoicePrefix: string;
  LogoFileId: string;
  StaffMaxDiscountPct: string;
  DefaultCreditDaysCustomer: string;
  DefaultCreditDaysVendor: string;
  AgingBuckets: string;
};

// Whole-number settings and their highest allowed value.
const NUMBERS: Partial<Record<keyof SettingsValues, number>> = {
  StaffMaxDiscountPct: 100,
  DefaultCreditDaysCustomer: 365,
  DefaultCreditDaysVendor: 365,
};

const FIELDS: {
  key: keyof SettingsValues;
  label: string;
  hint: string;
  placeholder: string;
  required?: boolean;
}[] = [
  {
    key: 'BusinessName',
    label: 'Business name',
    hint: 'The name customers will see on your invoices.',
    placeholder: 'e.g. UNIO Trading',
    required: true,
  },
  {
    key: 'BusinessAddress',
    label: 'Business address',
    hint: 'Your shop or business address.',
    placeholder: 'Street, area, city',
  },
  {
    key: 'BusinessPhone',
    label: 'Phone number',
    hint: 'A contact number customers can use.',
    placeholder: '+880 1XXXXXXXXX',
  },
  {
    key: 'BIN',
    label: 'BIN / VAT registration number',
    hint: 'Printed on invoices when VAT is applicable.',
    placeholder: 'Enter your BIN',
  },
  {
    key: 'InvoicePrefix',
    label: 'Invoice number prefix',
    hint: 'For example, INV produces invoice numbers such as INV-000001.',
    placeholder: 'INV',
  },
  {
    key: 'LogoFileId',
    label: 'Google Drive logo file ID',
    hint: 'Optional. Upload an image under 200 KB to the Invoices folder in Google Drive, then paste its file ID here.',
    placeholder: 'Paste Google Drive file ID',
  },
  {
    key: 'StaffMaxDiscountPct',
    label: 'Staff discount limit (%)',
    hint: 'The most a Staff user can discount a bill. 0 means only an Admin can give discounts.',
    placeholder: '0',
  },
  {
    key: 'DefaultCreditDaysCustomer',
    label: 'Customer credit days',
    hint: 'Default for new customers, 0 to 365.',
    placeholder: '30',
  },
  {
    key: 'DefaultCreditDaysVendor',
    label: 'Vendor payment days',
    hint: 'Default for new vendors, 0 to 365.',
    placeholder: '30',
  },
  {
    key: 'AgingBuckets',
    label: 'Aging periods (days)',
    hint: 'Ascending numbers used by the receivables and payables reports.',
    placeholder: '30,60,90',
  },
];

const EMPTY: SettingsValues = {
  BusinessName: '',
  BusinessAddress: '',
  BusinessPhone: '',
  BIN: '',
  InvoicePrefix: '',
  LogoFileId: '',
  StaffMaxDiscountPct: '',
  DefaultCreditDaysCustomer: '',
  DefaultCreditDaysVendor: '',
  AgingBuckets: '',
};

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-4 focus:ring-sky-100';

export default function Settings() {
  const [values, setValues] = useState<SettingsValues>(EMPTY);
  const [original, setOriginal] = useState<SettingsValues>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;

    call<Record<string, any>>('getSettings', {})
      .then(data => {
        if (!active) return;

        const loaded = { ...EMPTY };

        FIELDS.forEach(({ key }) => {
          const value = data?.[key];
          loaded[key] = value === undefined || value === null
            ? ''
            : String(value);
        });

        setValues(loaded);
        setOriginal(loaded);
      })
      .catch(err => {
        if (active) setError(err?.message || 'Could not load settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const dirty = useMemo(
    () => FIELDS.some(({ key }) => values[key] !== original[key]),
    [values, original]
  );

  function updateField(key: keyof SettingsValues, value: string) {
    setValues(current => ({ ...current, [key]: value }));
    setError('');
    setMessage('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!values.BusinessName.trim()) {
      setError('Please enter your business name.');
      return;
    }

    const payload: Record<string, string | number> = { ...values };

    for (const [key, max] of Object.entries(NUMBERS)) {
      const name = key as keyof SettingsValues;
      const text = values[name].trim();

      if (!/^\d+$/.test(text) || Number(text) > (max as number)) {
        const label = FIELDS.find(f => f.key === name)?.label;
        setError(`${label}: enter a whole number from 0 to ${max}.`);
        return;
      }

      payload[key] = Number(text);
    }

    setSaving(true);
    setError('');
    setMessage('');

    try {
      await call('updateSettings', { values: payload });
      setOriginal({ ...values });
      setMessage(
        'Your business details have been saved. New invoices will use these settings.'
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-[320px] place-items-center">
        <div className="text-center">
          <div className="mx-auto mb-3 h-9 w-9 animate-spin rounded-full border-4 border-sky-100 border-t-sky-600" />
          <p className="text-sm text-slate-500">Loading business settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Page heading */}
      <div className="overflow-hidden rounded-2xl bg-slate-950 text-white shadow-lg">
        <div className="relative p-6 sm:p-8">
          <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full bg-sky-500/20 blur-3xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-sky-200">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                BUSINESS CONFIGURATION
              </div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Business settings
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
                Manage your business identity and the information displayed on
                customer invoices.
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-sky-400/15 text-sky-300">
                <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.8">
                  <path d="M7 3h7l5 5v13H5V3h2Z" />
                  <path d="M14 3v6h5M8 14h8M8 18h8" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold">Invoice identity</p>
                <p className="text-xs text-slate-400">Business information</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Status messages */}
      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="font-bold">!</span>
          <p>{error}</p>
        </div>
      )}

      {message && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <span className="font-bold">✓</span>
          <div>
            <p className="font-semibold">Settings saved successfully</p>
            <p className="mt-1">{message}</p>
            <p className="mt-1 text-xs text-emerald-700">
              It may take up to 2 minutes for changes to appear everywhere.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={save} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Settings form */}
        <div className="space-y-6">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-5 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-sky-50 text-sky-700">
                  <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.8">
                    <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M9 9h.01M15 9h.01" />
                  </svg>
                </div>
                <div>
                  <h2 className="font-semibold text-slate-900">Business information</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Your official business details.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
              {FIELDS.slice(0, 4).map(field => (
                <div key={field.key} className={field.key === 'BusinessAddress' ? 'sm:col-span-2' : ''}>
                  <label htmlFor={field.key} className="mb-2 block text-sm font-medium text-slate-700">
                    {field.label}
                    {field.required && <span className="ml-1 text-red-500">*</span>}
                  </label>
                  <input
                    id={field.key}
                    className={inputClass}
                    value={values[field.key]}
                    onChange={event => updateField(field.key, event.target.value)}
                    placeholder={field.placeholder}
                    required={field.required}
                  />
                  <p className="mt-2 text-xs leading-5 text-slate-500">{field.hint}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-5 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-700">
                  <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.8">
                    <path d="M4 5h16v14H4zM8 9h8M8 13h5M8 16h3" />
                  </svg>
                </div>
                <div>
                  <h2 className="font-semibold text-slate-900">Invoice configuration</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Control invoice numbering and optional branding.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              {FIELDS.slice(4, 6).map(field => (
                <div key={field.key}>
                  <label htmlFor={field.key} className="mb-2 block text-sm font-medium text-slate-700">
                    {field.label}
                  </label>
                  <input
                    id={field.key}
                    className={inputClass}
                    value={values[field.key]}
                    onChange={event => updateField(field.key, event.target.value)}
                    placeholder={field.placeholder}
                  />
                  <p className="mt-2 text-xs leading-5 text-slate-500">{field.hint}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-5 sm:px-6">
              <h2 className="font-semibold text-slate-900">Sales and credit rules</h2>
              <p className="mt-1 text-xs text-slate-500">Discount limit, credit terms and report periods.</p>
            </div>

            <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
              {FIELDS.slice(6).map(field => (
                <div key={field.key}>
                  <label htmlFor={field.key} className="mb-2 block text-sm font-medium text-slate-700">
                    {field.label}
                  </label>
                  <input
                    id={field.key}
                    className={inputClass}
                    inputMode="numeric"
                    value={values[field.key]}
                    onChange={event => updateField(field.key, event.target.value)}
                    placeholder={field.placeholder}
                  />
                  <p className="mt-2 text-xs leading-5 text-slate-500">{field.hint}</p>
                </div>
              ))}
            </div>
          </section>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              {dirty ? 'You have unsaved changes.' : 'All changes are saved.'}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={!dirty || saving}
                onClick={() => {
                  setValues({ ...original });
                  setError('');
                  setMessage('');
                }}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Discard changes
              </button>
              <button
                type="submit"
                disabled={saving || !dirty}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Saving...
                  </>
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                    Save settings
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Live preview */}
        <aside className="space-y-4 lg:sticky lg:top-36">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Live preview
              </p>
              <h2 className="mt-1 font-semibold text-slate-900">Invoice identity</h2>
              <p className="mt-1 text-xs text-slate-500">
                Preview of the business details you are editing.
              </p>
            </div>

            <div className="m-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-700">
                    Invoice
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {values.InvoicePrefix.trim() || 'INV'}-000001
                  </p>
                </div>
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-slate-200 text-slate-500">
                  <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.6">
                    <path d="M4 5h16v14H4zM8 9h8M8 13h5" />
                  </svg>
                </div>
              </div>

              <div className="border-b border-slate-200 pb-4">
                <p className="break-words text-base font-bold text-slate-900">
                  {values.BusinessName.trim() || 'Your business name'}
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-slate-500">
                  {values.BusinessAddress || 'Business address will appear here'}
                </p>
                <p className="mt-1 break-words text-xs text-slate-500">
                  {values.BusinessPhone || 'Phone number'}
                </p>
              </div>

              <div className="space-y-2 py-4">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Customer</span>
                  <span>Invoice date</span>
                </div>
                <div className="flex justify-between text-xs font-medium text-slate-700">
                  <span>Customer name</span>
                  <span>DD/MM/YYYY</span>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Subtotal</span>
                  <span>৳ 0.00</span>
                </div>
                <div className="mt-2 flex justify-between text-xs text-slate-500">
                  <span>Total</span>
                  <span className="font-bold text-slate-900">৳ 0.00</span>
                </div>
              </div>

              {values.BIN && (
                <p className="mt-4 border-t border-slate-200 pt-3 text-[10px] text-slate-500">
                  BIN: {values.BIN}
                </p>
              )}
            </div>

            <div className="px-5 pb-5">
              <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                <span className="font-bold">i</span>
                <p>
                  This is a visual preview of your business details, not a
                  generated invoice. Actual invoice layout and VAT display
                  depend on the existing invoice system.
                </p>
              </div>
            </div>
          </section>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
                <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.8">
                  <path d="m5 12 4 4L19 6" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">Settings are protected</p>
                <p className="text-xs text-slate-500">Admin-only configuration</p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              These settings are managed through your existing server API.
              Only authorised administrators can access this page.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
