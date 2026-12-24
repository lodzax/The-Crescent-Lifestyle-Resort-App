import { useEffect, useState } from 'react';
import { Laptop, Trash2 } from 'lucide-react';
import { api, attempt } from '../api';

interface Device { id: string; name: string; enrolledBy: string; enrolledAt: string; lastSeen: string }

// Client computers that may send sales they recorded while the server could not be reached
export default function ClientComputers() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [error, setError] = useState('');

  const load = () => { void attempt(api<{ devices: Device[] }>('GET', '/devices').then(r => setDevices(r.devices))).then(e => setError(e || '')); };
  useEffect(load, []);

  const remove = async (d: Device) => {
    if (!window.confirm(`Stop "${d.name}" from sending offline sales? Use this when a computer is lost or sold. Sales it already holds will not reach the server until someone signs in on it while it is connected.`)) return;
    const failed = await attempt(api('DELETE', `/devices/${d.id}`));
    if (failed) setError(failed); else load();
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4 space-y-3" aria-labelledby="client-computers">
      <div>
        <h3 id="client-computers" className="text-sm font-bold text-slate-900 flex items-center gap-2"><Laptop className="h-4 w-4" /> Client computers</h3>
        <p className="text-xs text-slate-500">Computers with the Crescent client installed are added here the first time someone signs in on them while connected. They can then keep selling when the server cannot be reached and send those sales afterwards.</p>
      </div>
      {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
      {devices && devices.length === 0 && <p className="text-xs text-slate-400">No client computers yet.</p>}
      {devices && devices.length > 0 && (
        <table className="w-full text-left text-xs">
          <thead><tr className="text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-200"><th className="py-1.5">Computer</th><th>Added by</th><th>Added</th><th>Last sent sales</th><th /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {devices.map(d => (
              <tr key={d.id}>
                <td className="py-2 font-bold text-slate-900">{d.name}</td><td>{d.enrolledBy}</td><td>{d.enrolledAt}</td><td>{d.lastSeen}</td>
                <td className="text-right"><button type="button" onClick={() => void remove(d)} aria-label={`Remove ${d.name}`} className="text-[11px] font-bold inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"><Trash2 className="h-3 w-3" /> Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
