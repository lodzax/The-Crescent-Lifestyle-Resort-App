import React, { useState } from 'react';
import { 
  MapPin, 
  User, 
  Calendar, 
  DollarSign, 
  Check, 
  Compass, 
  Layers, 
  Info, 
  X, 
  Sparkles, 
  Building2,
  Phone,
  Mail,
  AlertCircle
} from 'lucide-react';
import { GuestBooking } from '../types';

interface ArrivalMapProps {
  bookings: GuestBooking[];
  onUpdateBookingStatus?: (id: string, status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled') => void;
}

export default function ArrivalMap({ bookings, onUpdateBookingStatus }: ArrivalMapProps) {
  const [filterType, setFilterType] = useState<'Pending' | 'Confirmed' | 'All'>('Pending');
  const [selectedBooking, setSelectedBooking] = useState<GuestBooking | null>(null);

  // Filter bookings to relevant accommodation items
  const accommodationBookings = bookings.filter(b => {
    const isAccom = b.bookingType === 'Accommodation';
    if (!isAccom) return false;
    
    if (filterType === 'Pending') return b.status === 'Pending';
    if (filterType === 'Confirmed') return b.status === 'Confirmed';
    return b.status === 'Pending' || b.status === 'Confirmed';
  });

  // Mapper to map a booking with room details to specific visual layout coordinates on the resort canvas
  const getMapCoordinates = (b: GuestBooking, idx: number) => {
    const norm = b.details.toLowerCase();
    
    // Exact mapping matches
    if (norm.includes('101')) return { label: 'Suite 101', area: 'Palms Oceanside Wing', x: 20, y: 72, colorClass: 'from-amber-400 to-amber-500' };
    if (norm.includes('102')) return { label: 'Suite 102', area: 'Palms Oceanside Wing', x: 30, y: 78, colorClass: 'from-orange-400 to-amber-500' };
    if (norm.includes('103')) return { label: 'Suite 103', area: 'Palms Oceanside Wing', x: 42, y: 80, colorClass: 'from-yellow-400 to-amber-500' };
    
    if (norm.includes('201')) return { label: 'Suite 201', area: 'Lakeside Lagoon Villas', x: 68, y: 64, colorClass: 'from-indigo-400 to-teal-500' };
    if (norm.includes('202')) return { label: 'Suite 202', area: 'Lakeside Lagoon Villas', x: 74, y: 72, colorClass: 'from-blue-400 to-teal-500' };
    if (norm.includes('203')) return { label: 'Suite 203', area: 'Lakeside Lagoon Villas', x: 80, y: 58, colorClass: 'from-cyan-400 to-teal-500' };
    
    if (norm.includes('301')) return { label: 'Chalet 301', area: 'Forest Ridge Escapes', x: 22, y: 26, colorClass: 'from-emerald-400 to-teal-600' };
    if (norm.includes('302')) return { label: 'Chalet 302', area: 'Forest Ridge Escapes', x: 34, y: 20, colorClass: 'from-teal-400 to-emerald-600' };
    if (norm.includes('303')) return { label: 'Chalet 303', area: 'Forest Ridge Escapes', x: 46, y: 16, colorClass: 'from-lime-400 to-emerald-600' };
    
    if (norm.includes('401')) return { label: 'Villa 401', area: 'Oceanic Cliffside Overlooks', x: 78, y: 24, colorClass: 'from-purple-400 to-indigo-600' };
    if (norm.includes('402')) return { label: 'Villa 402', area: 'Oceanic Cliffside Overlooks', x: 88, y: 32, colorClass: 'from-pink-400 to-rose-600' };
    
    // Logical category fallbacks
    if (norm.includes('cottage a')) return { label: 'Cottage A', area: 'Executive Garden Orchards', x: 12, y: 44, colorClass: 'from-amber-400 to-rose-500' };
    if (norm.includes('cottage b')) return { label: 'Cottage B', area: 'Executive Garden Orchards', x: 18, y: 50, colorClass: 'from-orange-400 to-rose-500' };
    if (norm.includes('pool') || norm.includes('sunset')) return { label: 'Sunset Deck Suites', area: 'Main Recreation Hub', x: 52, y: 34, colorClass: 'from-yellow-400 to-red-500' };
    
    // Deterministic distribution for dynamic additions
    const defaults = [
      { label: 'Suite 101', area: 'Palms Oceanside Wing', x: 22, y: 70, colorClass: 'from-sky-500 to-blue-600' },
      { label: 'Suite 201', area: 'Lakeside Lagoon Villas', x: 67, y: 62, colorClass: 'from-emerald-500 to-teal-600' },
      { label: 'Chalet 302', area: 'Forest Ridge Escapes', x: 33, y: 22, colorClass: 'from-violet-500 to-purple-600' },
      { label: 'Villa 402', area: 'Oceanic Cliffside Overlooks', x: 86, y: 28, colorClass: 'from-pink-500 to-rose-600' }
    ];
    
    return defaults[idx % defaults.length];
  };

  const handleCheckInDirectly = (bId: string) => {
    if (onUpdateBookingStatus) {
      onUpdateBookingStatus(bId, 'Confirmed');
      // Update local state if selected is active
      if (selectedBooking && selectedBooking.id === bId) {
        setSelectedBooking({ ...selectedBooking, status: 'Confirmed' });
      }
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-xxs p-4 space-y-4">
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-800 flex items-center gap-1.5 font-mono">
            <Compass className="h-4 w-4 text-sky-600 animate-spin-slow" /> Interactive Estate Arrival Map
          </h3>
          <p className="text-[10px] text-slate-500 font-mono">Tactile schematic locating live arrival flows across resort zones</p>
        </div>

        {/* Filter Controls */}
        <div className="flex items-center bg-slate-100 p-0.5 rounded border border-slate-200 text-[10px] font-mono leading-none">
          <button
            onClick={() => { setFilterType('Pending'); setSelectedBooking(null); }}
            className={`px-2 py-1 rounded font-bold cursor-pointer transition-all ${
              filterType === 'Pending' 
                ? 'bg-amber-500 text-white shadow-xs' 
                : 'text-slate-650 hover:bg-slate-200'
            }`}
          >
            Awaiting Check-in ({bookings.filter(b => b.status === 'Pending' && b.bookingType === 'Accommodation').length})
          </button>
          <button
            onClick={() => { setFilterType('Confirmed'); setSelectedBooking(null); }}
            className={`px-2 py-1 rounded font-bold cursor-pointer transition-all ${
              filterType === 'Confirmed' 
                ? 'bg-teal-600 text-white shadow-xs' 
                : 'text-slate-650 hover:bg-slate-200'
            }`}
          >
            Checked In ({bookings.filter(b => b.status === 'Confirmed' && b.bookingType === 'Accommodation').length})
          </button>
          <button
            onClick={() => { setFilterType('All'); setSelectedBooking(null); }}
            className={`px-2 py-1 rounded font-bold cursor-pointer transition-all ${
              filterType === 'All' 
                ? 'bg-slate-800 text-white shadow-xs' 
                : 'text-slate-650 hover:bg-slate-200'
            }`}
          >
            All Tracks
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Schematic Canvas Panel */}
        <div className="lg:col-span-8 relative bg-slate-900 overflow-hidden border border-slate-800 rounded-lg shadow-inner h-[280px] sm:h-[350px] flex flex-col justify-between">
          
          {/* Estuary Map Styling */}
          <div className="absolute inset-0 opacity-25 select-none pointer-events-none">
            {/* Grid Mesh */}
            <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.15) 1px, transparent 1px)', backgroundSize: '16px 16px' }} />
            
            {/* Water Wave Lines (Lagoon) */}
            <svg className="absolute w-full h-full text-sky-500/20" xmlns="http://www.w3.org/2000/svg">
              {/* Main Bay Coastlines */}
              <path d="M 0,220 Q 150,280 250,200 T 500,180 T 800,220 L 800,400 L 0,400 Z" fill="rgba(14,165,233,0.1)" stroke="rgba(14,165,233,0.15)" strokeWidth="2" />
              <path d="M 500,165 Q 560,260 700,220 T 900,180" fill="none" stroke="rgba(14,165,233,0.1)" strokeWidth="3" />
              {/* Private lagoon outline */}
              <circle cx="560" cy="210" r="45" fill="none" stroke="rgba(20,184,166,0.12)" strokeWidth="2" strokeDasharray="4 4" />
            </svg>
          </div>

          {/* Visual Sector Labels */}
          <div className="absolute left-3.5 top-3.5 pointer-events-none z-10 font-mono text-[9px] uppercase tracking-widest text-slate-400 font-bold">
            🛰️ Estate Grounds Satellite Schematic
          </div>

          {/* Core Geographical Sectors on Map Background */}
          {/* Forest Ridge */}
          <div className="absolute left-[34%] top-[10%] p-1 px-2 border border-emerald-950 bg-emerald-500/5 rounded text-[8px] font-mono uppercase tracking-wider text-emerald-400 font-bold pointer-events-none">
            🌲 Forest Ridge Chalets
          </div>
          {/* Oceanic Cliffside */}
          <div className="absolute right-[8%] top-[14%] p-1 px-2 border border-purple-950 bg-purple-500/5 rounded text-[8px] font-mono uppercase tracking-wider text-purple-400 font-bold pointer-events-none">
            🏔️ Oceanic Cliffside Overlook
          </div>
          {/* Lobby Garden suites */}
          <div className="absolute left-[45%] top-[46%] p-1 px-2 border border-slate-850 bg-slate-800/20 rounded text-[8px] font-mono uppercase tracking-wider text-slate-300 font-bold pointer-events-none flex items-center gap-1">
            <Building2 className="h-2 w-2 text-teal-400" /> Lobby Clubhouse
          </div>
          {/* Palms Oceanside */}
          <div className="absolute left-[8%] top-[80%] p-1 px-2 border border-amber-950 bg-amber-500/5 rounded text-[8px] font-mono uppercase tracking-wider text-amber-400 font-bold pointer-events-none">
            🌴 Palms Oceanside Wing
          </div>
          {/* Lakeside Lagoon */}
          <div className="absolute right-[12%] top-[78%] p-1 px-2 border border-teal-950 bg-teal-500/5 rounded text-[8px] font-mono uppercase tracking-wider text-teal-400 font-bold pointer-events-none">
            🌊 Lakeside Lagoon Suite
          </div>

          {/* PLOTTED PINS */}
          <div className="absolute inset-0">
            {accommodationBookings.map((b, idx) => {
              const marker = getMapCoordinates(b, idx);
              const isSelected = selectedBooking?.id === b.id;
              const isPending = b.status === 'Pending';
              
              return (
                <div 
                  key={b.id} 
                  className="absolute cursor-pointer group select-none transition-all duration-300" 
                  style={{ left: `${marker.x}%`, top: `${marker.y}%`, transform: 'translate(-50%, -50%)', zIndex: isSelected ? 30 : 20 }}
                  onClick={() => setSelectedBooking(b)}
                >
                  {/* Outer Pulsing Wave */}
                  <div className={`absolute -inset-2.5 rounded-full opacity-60 pointer-events-none transition-transform duration-500 scale-100 ${
                    isSelected ? 'animate-pulse bg-sky-500/35 border border-sky-400/50' : ''
                  }`} />
                  
                  {/* Ping Animation for Pending Awaiting ones */}
                  {isPending && !isSelected && (
                    <span className="absolute inline-flex h-6 w-6 rounded-full bg-amber-500/30 opacity-75 animate-ping -left-1.5 -top-1.5"></span>
                  )}
                  {/* Ping Animation for Confirmed in-house */}
                  {!isPending && !isSelected && (
                    <span className="absolute inline-flex h-5 w-5 rounded-full bg-teal-500/20 opacity-60 animate-ping -left-1 -top-1"></span>
                  )}

                  {/* Core Icon Wrapper */}
                  <div className={`relative h-6 w-6 rounded-full flex items-center justify-center border transition-all shadow-md group-hover:scale-110 ${
                    isSelected 
                      ? 'bg-sky-500 border-sky-300 text-white ring-2 ring-sky-400/40 scale-110' 
                      : isPending 
                        ? 'bg-amber-500 border-amber-300 text-slate-900 group-hover:ring-2 group-hover:ring-amber-300/40' 
                        : 'bg-teal-600 border-teal-400 text-white group-hover:ring-2 group-hover:ring-teal-400/40'
                  }`}>
                    <MapPin className={`h-3 w-3 ${isSelected ? 'animate-bounce' : ''}`} />
                  </div>

                  {/* Hover tooltip label */}
                  <div className="absolute left-1/2 -translate-x-1/2 top-7 scale-0 group-hover:scale-100 transition-all bg-slate-950 bg-opacity-95 text-[9px] font-mono text-white p-1 px-1.5 rounded whitespace-nowrap shadow-xl pointer-events-none border border-slate-800 flex items-center gap-1">
                    <span className={`h-1.5 w-1.5 rounded-full ${isPending ? 'bg-amber-400' : 'bg-teal-400'}`}></span>
                    <span className="font-bold">{b.guestName.split(' ')[0]}</span>
                    <span className="text-slate-400">({marker.label})</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer Water Legend */}
          <div className="p-2 px-3 bg-slate-950 bg-opacity-65 border-t border-slate-900 text-[10px] font-mono text-slate-400 flex items-center justify-between z-10 select-none">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500"></span> Upcoming (Gold Pin)
              <span className="h-2 w-2 rounded-full bg-teal-500 ml-2"></span> In-house (Teal Pin)
            </span>
            <span className="text-[8px] text-zinc-500">
              Interactive Map Sync Active
            </span>
          </div>

        </div>

        {/* Guest Booking Details / Control Card Panel */}
        <div className="lg:col-span-4 flex flex-col justify-between h-full bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-3 min-h-[200px]">
          
          {selectedBooking ? (
            <div className="space-y-3.5 animate-in fade-in duration-200">
              {/* Detail Header */}
              <div className="flex justify-between items-start pb-2 border-b border-slate-200">
                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-[8.5px] font-mono text-slate-500 font-bold uppercase tracking-wider">
                    <Sparkles className="h-3 w-3 text-sky-500" /> Suite Assignment Profile
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 font-sans leading-tight">
                    {selectedBooking.guestName}
                  </h4>
                  <div className="bg-sky-50 text-sky-800 border border-sky-100 font-mono text-[9.5px] px-1.5 py-0.5 rounded-sm inline-block">
                    {selectedBooking.details}
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedBooking(null)}
                  className="p-1 text-slate-400 hover:text-slate-650 rounded hover:bg-slate-200/50 cursor-pointer transition-all"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Grid of details */}
              <div className="space-y-2 text-[10.5px]">
                {/* Stay Dates */}
                <div className="flex items-start gap-1.5 font-mono">
                  <Calendar className="h-3.5 w-3.5 text-slate-400 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="text-slate-400 text-[8.5px] uppercase block leading-none font-bold">Stay Period</span>
                    <span className="text-slate-750 text-xs">{selectedBooking.startDate} to {selectedBooking.endDate}</span>
                  </div>
                </div>

                {/* Contacts */}
                <div className="grid grid-cols-1 gap-1.5 pt-1.5 border-t border-slate-150 border-slate-200/60 font-mono">
                  <div className="flex items-center gap-1.5">
                    <Mail className="h-3 w-3 text-slate-400" />
                    <span className="text-slate-600 truncate text-[10px]">{selectedBooking.guestEmail}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Phone className="h-3 w-3 text-slate-400" />
                    <span className="text-slate-600 text-[10px]">{selectedBooking.guestPhone}</span>
                  </div>
                </div>

                {/* Ledger & Paid Status */}
                <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between font-mono">
                  <div className="space-y-0.5">
                    <span className="text-slate-400 text-[8.5px] uppercase block leading-none font-bold">Total Charge</span>
                    <span className="text-slate-900 text-xs font-bold tracking-tight">${selectedBooking.totalPriceUSD.toLocaleString()}</span>
                  </div>
                  <div className="text-right space-y-1">
                    <span className="text-slate-400 text-[8.5px] uppercase block leading-none font-bold">Paid Ledger</span>
                    <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border uppercase font-mono ${
                      selectedBooking.paidStatus === 'Paid' 
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                        : selectedBooking.paidStatus === 'Partial'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}>
                      {selectedBooking.paidStatus}
                    </span>
                  </div>
                </div>
              </div>

              {/* Direct Tactical Buttons */}
              <div className="pt-2">
                {selectedBooking.status === 'Pending' ? (
                  <button
                    onClick={() => handleCheckInDirectly(selectedBooking.id)}
                    className="w-full py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-mono text-[10.5px] font-bold rounded flex items-center justify-center gap-1 cursor-pointer transition-all shadow-xs"
                  >
                    <Check className="h-3.5 w-3.5" /> Check In & Assign Suite
                  </button>
                ) : (
                  <div className="p-2 bg-emerald-50 border border-emerald-100 rounded text-[10px] text-emerald-800 font-mono flex items-center gap-1">
                    <Check className="h-3.5 w-3.5 text-emerald-600" /> Suite is confirmed & occupied.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8 text-center h-full text-slate-400">
              <Compass className="h-8 w-8 text-slate-300 stroke-1 animate-pulse mb-2" />
              <h4 className="text-[11px] uppercase font-bold tracking-wider text-slate-600 font-mono">No Suite Selected</h4>
              <p className="text-[10px] text-slate-400 max-w-[200px] mt-1 font-sans">
                Click on any of the active gold/teal room pins on the diagram to inspect guest booking details.
              </p>
              
              {accommodationBookings.length > 0 && (
                <div className="mt-4 w-full bg-white border border-slate-150 border-slate-200 p-2 rounded-md font-mono text-left max-h-[110px] overflow-y-auto">
                  <span className="text-[8px] font-bold text-slate-450 block uppercase mb-1">Selectable Guests ({accommodationBookings.length}):</span>
                  {accommodationBookings.map((b, idx) => (
                    <button
                      key={b.id}
                      onClick={() => setSelectedBooking(b)}
                      className="w-full text-left p-1 text-[9.5px] hover:bg-slate-50 border-b border-slate-100 last:border-none focus:outline-none flex justify-between items-center text-slate-700"
                    >
                      <span className="truncate max-w-[100px] font-bold">{b.guestName}</span>
                      <span className="text-[8px] bg-slate-100 text-slate-550 px-1 rounded truncate">Room {b.details.replace(/[^0-9]/g, '') || b.details}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick Stats Helper */}
          <div className="bg-white border border-slate-200 rounded p-2 text-[10px] font-mono text-slate-500 space-y-1">
            <span className="text-[8.5px] uppercase font-bold text-slate-400 block tracking-wider flex items-center gap-1">
              <AlertCircle className="h-2.5 w-2.5 text-sky-505 text-sky-600" /> Operations Overview
            </span>
            <div className="flex justify-between items-center">
              <span>Awaiting Arrivals:</span>
              <strong className="text-amber-600 font-bold">{bookings.filter(b => b.status === 'Pending' && b.bookingType === 'Accommodation').length} suites</strong>
            </div>
            <div className="flex justify-between items-center">
              <span>In-house Occupancy:</span>
              <strong className="text-teal-600 font-bold">{bookings.filter(b => b.status === 'Confirmed' && b.bookingType === 'Accommodation').length} suites</strong>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
