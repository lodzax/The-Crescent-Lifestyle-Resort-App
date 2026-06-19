import React, { useState } from 'react';
import { 
  Calendar, 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  DollarSign, 
  Sparkles, 
  Filter, 
  Plus, 
  Check, 
  X, 
  Send,
  Building,
  Heart,
  Camera,
  Coffee,
  Globe,
  Loader2,
  CalendarCheck2
} from 'lucide-react';
import { GuestBooking, BookingType, CurrencyType, OperationalRole, StaffSchedule } from '../types';
import { CURRIC_RATES, convertCurrency } from '../data';
import { triggerGuestNotification } from '../utils';

interface BookingsProps {
  bookings: GuestBooking[];
  staff: StaffSchedule[];
  role: OperationalRole;
  onAddBooking: (newBooking: GuestBooking) => void;
  onUpdateBookingStatus: (id: string, status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled') => void;
  onTriggerNotificationLog: (log: any) => void;
}

export default function Bookings({ 
  bookings, 
  staff,
  role, 
  onAddBooking, 
  onUpdateBookingStatus,
  onTriggerNotificationLog
}: BookingsProps) {
  // State
  const [activeFilter, setActiveFilter] = useState<BookingType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showAddForm, setShowAddForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Form Fields State
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [bookingType, setBookingType] = useState<BookingType>('Accommodation');
  const [details, setDetails] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [priceUSD, setPriceUSD] = useState('');
  const [currency, setCurrency] = useState<CurrencyType>('USD');
  const [assignedStaff, setAssignedStaff] = useState('');

  const [notificationPreview, setNotificationPreview] = useState<any>(null);

  // Filter schedules
  const availableButlerStaff = staff.filter(s => s.department.includes('Events') || s.department.includes('Reception'));

  // Filtering list
  const filteredBookings = bookings.filter(b => {
    const matchesTab = activeFilter === 'ALL' || b.bookingType === activeFilter;
    const matchesStatus = statusFilter === 'ALL' || b.status === statusFilter;
    const matchesSearch = b.guestName.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          b.details.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          b.guestEmail.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesTab && matchesStatus && matchesSearch;
  });

  // Handle addition
  const handleSubmitBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName || !guestEmail || !startDate || !endDate || !priceUSD) {
      alert("Please complete all required fields.");
      return;
    }

    const price = parseFloat(priceUSD);
    const converted = convertCurrency(price, currency);

    const newBooking: GuestBooking = {
      id: `B-${Math.floor(1000 + Math.random() * 9000)}`,
      guestName,
      guestEmail,
      guestPhone: guestPhone || '+1 (555) 000-0000',
      bookingType,
      details,
      startDate,
      endDate,
      status: 'Confirmed', // confirm immediately or set pending
      totalPriceUSD: price,
      currencyCharged: currency,
      payoutAmount: converted.amount,
      paidStatus: 'Unpaid',
      assignedStaffId: assignedStaff || undefined,
      timestamp: new Date().toISOString()
    };

    onAddBooking(newBooking);

    // Trigger auto notifications
    const simulatedNotification = triggerGuestNotification(newBooking, "The Crescent Lifestyle Resort");
    onTriggerNotificationLog(simulatedNotification);

    // Showcase alert of dispatch
    setNotificationPreview(simulatedNotification);

    // Reset Form
    setGuestName('');
    setGuestEmail('');
    setGuestPhone('');
    setDetails('');
    setStartDate('');
    setEndDate('');
    setPriceUSD('');
    setAssignedStaff('');
    setShowAddForm(false);
  };

  // Status badge style helper
  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'Confirmed': return 'bg-emerald-50 text-emerald-800 border border-emerald-100';
      case 'Pending': return 'bg-amber-50 text-amber-800 border border-amber-100 animate-pulse';
      case 'Completed': return 'bg-slate-100 text-slate-800 border border-slate-200';
      case 'Cancelled': return 'bg-red-50 text-red-800 border border-red-100';
      default: return 'bg-slate-50 text-slate-600';
    }
  };

  const getBookingTypeIcon = (type: BookingType) => {
    switch (type) {
      case 'Accommodation': return <Building className="h-4 w-4" />;
      case 'Conferencing': return <Globe className="h-4 w-4" />;
      case 'Meals': return <Coffee className="h-4 w-4" />;
      case 'Weddings': return <Heart className="h-4 w-4" />;
      case 'Parties': return <Sparkles className="h-4 w-4" />;
      case 'Photo Shoot': return <Camera className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1.5 border-b border-slate-205">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900">Guest Bookings Registry</h2>
          <p className="text-[10px] text-slate-500 font-mono">Consolidated Accommodations, Photo Shoots, Weddings & strategic events</p>
        </div>
        
        {role !== 'Chef/Kitchen' && role !== 'Butcher/Cafe' && (
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-mono px-2.5 py-1.5 rounded transition-all font-bold whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            {showAddForm ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {showAddForm ? 'Cancel Creation' : 'New Strategic Booking'}
          </button>
        )}
      </div>

      {/* Pop-up Guest Notification Confirmation Alert */}
      {notificationPreview && (
        <div className="bg-teal-50 border border-teal-200 text-teal-850 p-2.5 rounded flex flex-col md:flex-row md:items-center justify-between gap-3 animate-fade-in text-[11px]">
          <div className="flex items-start gap-2.5">
            <div className="p-1 px-1.5 bg-teal-100 rounded text-teal-800 mt-0.5 font-mono text-[9px] font-bold">
              ✓ SENT
            </div>
            <div>
              <h4 className="font-bold uppercase tracking-wider text-[10px] text-teal-900 font-mono">Automated Resort Notification Dispatched</h4>
              <p className="text-slate-600 font-mono text-[10px] mt-0.5">
                Target: <span className="font-bold text-slate-850">{notificationPreview.guestName}</span> &lt;{notificationPreview.guestEmail}&gt;.
              </p>
              <blockquote className="text-[10px] bg-white/70 p-1.5 rounded mt-1.5 border-l-2 border-teal-600 italic text-slate-600 max-w-xl font-mono">
                &quot;{notificationPreview.subject}&quot;
              </blockquote>
            </div>
          </div>
          <button 
            onClick={() => setNotificationPreview(null)}
            className="text-[9px] font-mono font-bold bg-white text-teal-850 border border-teal-200 px-2 py-0.8 rounded hover:bg-teal-100 self-end md:self-center cursor-pointer"
          >
            Acknowledge Alert
          </button>
        </div>
      )}

      {/* Add New Room Booking Form */}
      {showAddForm && (
        <form onSubmit={handleSubmitBooking} className="bg-white p-3.5 rounded border border-teal-600/30 shadow-xs space-y-4 animate-fade-in">
          <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
            <Calendar className="h-4 w-4 text-teal-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Create Unified Resort Booking Record</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Guest Name */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Guest Primary Name <span className="text-red-500">*</span></label>
              <div className="relative">
                <User className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="text" 
                  value={guestName} 
                  onChange={e => setGuestName(e.target.value)}
                  placeholder="e.g. Lord Harrington" 
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50 font-mono"
                  required
                />
              </div>
            </div>

            {/* Email */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Email Address <span className="text-red-500">*</span></label>
              <div className="relative">
                <Mail className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="email" 
                  value={guestEmail} 
                  onChange={e => setGuestEmail(e.target.value)}
                  placeholder="name@noble.com" 
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50 font-mono"
                  required
                />
              </div>
            </div>

            {/* Phone */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Contact Phone Number</label>
              <div className="relative">
                <Phone className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="text" 
                  value={guestPhone} 
                  onChange={e => setGuestPhone(e.target.value)}
                  placeholder="+44 7911 110928" 
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50 font-mono"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {/* Booking Type */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Service Division</label>
              <select 
                value={bookingType}
                onChange={e => setBookingType(e.target.value as BookingType)}
                className="w-full text-xs px-2 py-1.5 rounded border border-slate-205 bg-slate-50/50 focus:outline-none focus:border-slate-400 font-mono"
              >
                <option value="Accommodation">Accommodation (Suite/Room)</option>
                <option value="Conferencing">Conferencing (Hall Select)</option>
                <option value="Meals">Meals (Dining Reservation)</option>
                <option value="Weddings">Weddings (Garden / Pavilion)</option>
                <option value="Parties">Parties (BBQ / Deck Lounge)</option>
                <option value="Photo Shoot">Photo Shoot (Scenic locations)</option>
              </select>
            </div>

            {/* Spec details */}
            <div className="space-y-1 md:col-span-2">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Location Details / Spec Notes</label>
              <div className="relative">
                <MapPin className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="text" 
                  value={details}
                  onChange={e => setDetails(e.target.value)}
                  placeholder="e.g. Royal Suite 105, Garden Lawn B & Catering" 
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50 font-mono"
                />
              </div>
            </div>

            {/* Handled by Staff */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Assigned Staff Host</label>
              <select 
                value={assignedStaff}
                onChange={e => setAssignedStaff(e.target.value)}
                className="w-full text-xs px-2 py-1.5 rounded border border-slate-205 bg-slate-50/50 focus:outline-none focus:border-slate-400 font-mono"
              >
                <option value="">-- No Liaison Officer --</option>
                {availableButlerStaff.map(st => (
                  <option key={st.id} value={st.id}>{st.staffName} ({st.role})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {/* Start Date */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Check-In / Start <span className="text-red-500">*</span></label>
              <input 
                type="date" 
                value={startDate} 
                onChange={e => setStartDate(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50 font-mono"
                required
              />
            </div>

            {/* End Date */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Check-Out / End <span className="text-red-500">*</span></label>
              <input 
                type="date" 
                value={endDate} 
                onChange={e => setEndDate(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50 font-mono"
                required
              />
            </div>

            {/* Pricing USD */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Pricing (USD Base) <span className="text-red-500">*</span></label>
              <div className="relative">
                <DollarSign className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="number" 
                  step="0.01"
                  value={priceUSD} 
                  onChange={e => setPriceUSD(e.target.value)}
                  placeholder="e.g. 1500.00" 
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50 font-mono"
                  required
                />
              </div>
            </div>

            {/* Charge Currency */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Billing Currency</label>
              <select 
                value={currency}
                onChange={e => setCurrency(e.target.value as CurrencyType)}
                className="w-full text-xs px-2 py-1.5 rounded border border-slate-205 bg-slate-50/50 focus:outline-none focus:border-slate-400 font-mono"
              >
                {CURRIC_RATES.map(cur => (
                  <option key={cur.code} value={cur.code}>{cur.code} ({cur.symbol}) • Rate {cur.rate}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-[10px] font-mono font-bold px-3 py-1.5 rounded border border-slate-205 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="text-[10px] font-mono font-bold tracking-tight bg-slate-900 border border-slate-950 hover:bg-slate-800 text-white px-4 py-1.5 rounded flex items-center gap-1 cursor-pointer"
            >
              <CalendarCheck2 className="h-3.5 w-3.5 text-teal-400" /> Confirm Booking & Alerts
            </button>
          </div>
        </form>
      )}
            {/* Filter Tabs & Searches */}
      <div className="bg-white p-2 rounded border border-slate-205 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        
        {/* Reservation Types Scroll */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          <button
            onClick={() => setActiveFilter('ALL')}
            className={`px-2 py-1 rounded text-[10px] font-mono font-bold min-w-[70px] cursor-pointer transition-all ${
              activeFilter === 'ALL' 
                ? 'bg-slate-900 text-white shadow-xs' 
                : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            All Services
          </button>
          {(['Accommodation', 'Conferencing', 'Meals', 'Weddings', 'Parties', 'Photo Shoot'] as BookingType[]).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveFilter(tab)}
              className={`px-2 py-1 rounded text-[10px] font-mono font-bold cursor-pointer transition-all flex items-center gap-1 whitespace-nowrap ${
                activeFilter === tab 
                  ? 'bg-slate-900 text-white shadow-xs' 
                  : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              {getBookingTypeIcon(tab)}
              {tab}
            </button>
          ))}
        </div>

        {/* Filters and Inputs */}
        <div className="flex flex-col sm:flex-row gap-1.5">
          {/* Status Select */}
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="text-[10px] font-mono font-bold border border-slate-205 py-1 px-1.5 rounded focus:outline-none bg-slate-50/55"
          >
            <option value="ALL">All Statuses</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Pending">Pending</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          {/* Search box */}
          <div className="relative">
            <input
              type="text"
              placeholder="Search Guest/Details..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="text-[10px] p-1.5 pl-2.5 pr-6 border border-slate-205 rounded w-full sm:w-[180px] focus:outline-none focus:border-slate-300 font-mono"
            />
            <Filter className="absolute right-2 top-2 h-3 w-3 text-slate-400" />
          </div>
        </div>

      </div>

      {/* Bookings Collection List Grid */}
      {filteredBookings.length === 0 ? (
        <div className="bg-white py-12 text-center border rounded border-dashed border-slate-250 text-slate-400">
          <Calendar className="h-8 w-8 text-slate-300 mx-auto mb-2" />
          <h4 className="font-bold text-slate-800 text-xs font-mono uppercase tracking-wider">No Reservations Located</h4>
          <p className="text-[10px] text-slate-400 mt-0.5 font-mono">Adjust search metrics or create a new booking above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredBookings.map((b) => {
            const converted = convertCurrency(b.totalPriceUSD, b.currencyCharged);
            const assignedName = staff.find(s => s.id === b.assignedStaffId)?.staffName || 'Unassigned';
            
            return (
              <div 
                key={b.id} 
                className="bg-white p-3 rounded border border-slate-205 shadow-xs hover:border-slate-350 transition-all flex flex-col justify-between gap-3 group"
              >
                {/* Header info */}
                <div className="space-y-1">
                  <div className="flex justify-between items-start">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[8px] font-mono font-bold ${
                      b.bookingType === 'Accommodation' ? 'bg-indigo-50 text-indigo-700 border border-indigo-100/60' :
                      b.bookingType === 'Weddings' ? 'bg-pink-50 text-pink-700 border border-pink-100/60' :
                      b.bookingType === 'Conferencing' ? 'bg-purple-50 text-purple-700 border border-purple-100/60' :
                      b.bookingType === 'Photo Shoot' ? 'bg-amber-50 text-amber-705 border border-amber-100/60' :
                      b.bookingType === 'Parties' ? 'bg-orange-50 text-orange-700 border border-orange-100/60' :
                      'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}>
                      {getBookingTypeIcon(b.bookingType)}
                      {b.bookingType}
                    </span>
                    <span className="text-[8px] font-mono text-slate-400 block">{b.id}</span>
                  </div>

                  <div className="space-y-0.5">
                    <h3 className="text-xs font-bold text-slate-900 tracking-tight leading-tight">{b.guestName}</h3>
                    <p className="text-[10px] text-slate-500 font-mono flex items-center gap-1 select-all">
                      <Mail className="h-3 w-3 text-slate-400" /> {b.guestEmail}
                    </p>
                    <p className="text-[10px] text-slate-500 font-sans flex items-center gap-1 select-all">
                      <Phone className="h-3 w-3 text-slate-400" /> {b.guestPhone}
                    </p>
                  </div>
                </div>

                {/* Reservation particulars */}
                <div className="p-2 bg-slate-50/70 rounded space-y-1.5 text-[10.5px] text-slate-650 border border-slate-150/40">
                  <div className="flex items-start gap-1">
                    <MapPin className="h-3 w-3 text-slate-400 mt-0.5 shrink-0" />
                    <span className="font-bold text-slate-700 font-mono text-[9px] select-all truncate">{b.details || 'General Ground Access'}</span>
                  </div>
                  <div className="flex items-center gap-1 font-mono text-slate-500 text-[9.5px]">
                    <Calendar className="h-3 w-3 text-slate-450" />
                    <span>{b.startDate} to {b.endDate}</span>
                  </div>
                  <div className="flex items-center gap-1 justify-between text-[9.5px] pt-1 border-t border-slate-200/50">
                    <span className="text-slate-455 font-mono text-[9px]">Assigned Host:</span>
                    <span className="text-slate-705 font-bold font-mono text-[9px]">{assignedName}</span>
                  </div>
                </div>

                {/* Pricing & State update triggers */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-150/60">
                  <div className="space-y-0.2">
                    <span className="text-[8px] font-mono tracking-wider uppercase text-slate-400 block">Total Ledger Amount</span>
                    <div className="flex items-baseline gap-0.5">
                      <span className="text-xs font-bold font-mono text-slate-900">${b.totalPriceUSD.toLocaleString()}</span>
                      {b.currencyCharged !== 'USD' && (
                        <span className="text-[9px] text-teal-800 font-bold font-mono bg-teal-50 px-1 py-0.2 rounded border border-teal-100/45">
                          {b.currencyCharged} {converted.amount.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions depending on role */}
                  <div className="flex items-center">
                    <select
                      value={b.status}
                      onChange={(e) => {
                        const newStat = e.target.value as any;
                        onUpdateBookingStatus(b.id, newStat);
                        // Trigger dynamic notification for state modification
                        const updatedNotification = triggerGuestNotification({ ...b, status: newStat }, "The Crescent Lifestyle Resort");
                        onTriggerNotificationLog(updatedNotification);
                        setNotificationPreview(updatedNotification);
                      }}
                      className={`text-[9px] font-mono font-bold p-1 rounded focus:outline-none cursor-pointer ${getStatusBadgeClass(b.status)}`}
                    >
                      <option value="Pending">Pending</option>
                      <option value="Confirmed">Confirmed</option>
                      <option value="Completed">Completed</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
