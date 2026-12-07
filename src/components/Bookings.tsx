import React, { useState } from 'react';
import Pagination, { usePagination } from './Pagination';
import ViewToggle, { useViewMode } from './ViewToggle';
import { 
  Calendar, 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  DollarSign, 
  Sparkles, 
  Filter,
  Search as SearchIcon, 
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
  CalendarCheck2,
  Waves,
  Flame,
  Palmtree,
  Utensils
} from 'lucide-react';
import { GuestBooking, BookingType, CurrencyType, OperationalRole, StaffSchedule } from '../types';
import { currencyRates, convertCurrency } from '../data';
import { CompanySettings } from '../company';
import { triggerGuestNotification, uid } from '../utils';

interface BookingsProps {
  company: CompanySettings;
  bookings: GuestBooking[];
  staff: StaffSchedule[];
  role: OperationalRole;
  onAddBooking: (newBooking: GuestBooking) => void;
  onUpdateBookingStatus: (id: string, status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled') => void;
  onTriggerNotificationLog: (log: any) => void;
}

const BOOKING_COLORS: Record<string, string> = {
  Accommodation: 'border-t-blue-500 from-blue-50',
  Conferencing: 'border-t-violet-500 from-violet-50',
  Meals: 'border-t-orange-500 from-orange-50',
  Weddings: 'border-t-pink-500 from-pink-50',
  Parties: 'border-t-amber-500 from-amber-50',
  'Photo Shoot': 'border-t-cyan-500 from-cyan-50',
  Pool: 'border-t-sky-500 from-sky-50',
  Boma: 'border-t-red-500 from-red-50',
  'Mini Island': 'border-t-emerald-500 from-emerald-50',
  Cafe: 'border-t-yellow-600 from-yellow-50',
  Restaurant: 'border-t-rose-500 from-rose-50',
};

const BOOKING_TYPES: BookingType[] = [
  'Accommodation', 'Conferencing', 'Meals', 'Weddings', 'Parties', 'Photo Shoot',
  'Pool', 'Boma', 'Mini Island', 'Cafe', 'Restaurant'
];

const BOOKING_BADGE_COLORS: Record<string, string> = {
  Pool: 'bg-sky-50 text-sky-700 border border-sky-100/60',
  Boma: 'bg-red-50 text-red-700 border border-red-100/60',
  'Mini Island': 'bg-emerald-50 text-emerald-700 border border-emerald-100/60',
  Cafe: 'bg-yellow-50 text-yellow-800 border border-yellow-100/60',
  Restaurant: 'bg-rose-50 text-rose-700 border border-rose-100/60',
};

export default function Bookings({ 
  bookings, 
  staff,
  role, 
  onAddBooking, 
  company,
  onUpdateBookingStatus,
  onTriggerNotificationLog
}: BookingsProps) {
  const rates = currencyRates(company);
  // State
  const [viewMode, setViewMode] = useViewMode('crescent_view_bookings');
  const [activeFilter, setActiveFilter] = useState<BookingType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showAddForm, setShowAddForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [facilityFilter, setFacilityFilter] = useState<string>('ALL');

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

  // Filtering list (same search & filters as the Dashboard roster)
  const deptOptions = Array.from(new Set(bookings.map(b => b.bookingType))).sort();
  const facilityOptions = Array.from(new Set(
    bookings.filter(b => activeFilter === 'ALL' || b.bookingType === activeFilter).map(b => b.details)
  )).sort();
  const isFiltering = searchTerm.trim() !== '' || activeFilter !== 'ALL' || facilityFilter !== 'ALL' || statusFilter !== 'ALL';
  const clearFilters = () => { setSearchTerm(''); setActiveFilter('ALL'); setFacilityFilter('ALL'); setStatusFilter('ALL'); };
  const selectCls = (active: boolean) =>
    `text-sm py-2 px-2.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-300 ${active ? 'border-blue-400 bg-blue-50 text-blue-700 font-medium' : 'border-slate-200 bg-white text-slate-700'}`;

  const filteredBookings = bookings.filter(b => {
    const q = searchTerm.trim().toLowerCase();
    const matchesDept = activeFilter === 'ALL' || b.bookingType === activeFilter;
    const matchesFacility = facilityFilter === 'ALL' || b.details === facilityFilter;
    const matchesStatus = statusFilter === 'ALL' || b.status === statusFilter;
    const matchesSearch = !q || [b.guestName, b.guestEmail, b.details, b.bookingType, b.id, b.status]
      .some(v => (v || '').toLowerCase().includes(q));
    return matchesDept && matchesFacility && matchesStatus && matchesSearch;
  });

  const pg = usePagination(filteredBookings, [activeFilter, facilityFilter, statusFilter, searchTerm].join('|'), 'crescent_pagesize_bookings');

  // Handle addition
  const handleSubmitBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName || !guestEmail || !startDate || !endDate || !priceUSD) {
      alert("Please complete all required fields.");
      return;
    }

    const price = parseFloat(priceUSD);
    const newBooking: GuestBooking = {
      id: uid('B'),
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
      payoutAmount: 0, // USD amount paid so far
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
      case 'Pending': return 'bg-amber-50 text-amber-800 border border-amber-100';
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
      case 'Pool': return <Waves className="h-4 w-4" />;
      case 'Boma': return <Flame className="h-4 w-4" />;
      case 'Mini Island': return <Palmtree className="h-4 w-4" />;
      case 'Cafe': return <Coffee className="h-4 w-4" />;
      case 'Restaurant': return <Utensils className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white">Guest Bookings Registry</h2>
          <p className="text-sm text-white/85">Consolidated Accommodations, Pool, Boma, Mini Island, Cafe, Restaurant, Photo Shoots, Weddings & strategic events</p>
        </div>
        
        {role !== 'Chef/Kitchen' && role !== 'Butcher/Cafe' && (
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="flex items-center gap-1 bg-white/20 hover:bg-white/30 text-white border border-white/30 text-xs px-2.5 py-1.5 rounded-lg transition-all font-bold whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            {showAddForm ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {showAddForm ? 'Cancel Creation' : 'New Strategic Booking'}
          </button>
        )}
      </div>

      {/* Pop-up Guest Notification Confirmation Alert */}
      {notificationPreview && (
        <div className="bg-blue-50 border border-blue-200 text-blue-850 p-2.5 rounded-lg flex flex-col md:flex-row md:items-center justify-between gap-3 animate-fade-in text-[11px]">
          <div className="flex items-start gap-2.5">
            <div className="p-1 px-1.5 bg-blue-100 rounded-lg text-blue-800 mt-0.5 text-[11px] font-bold">
              ✓ SENT
            </div>
            <div>
              <h4 className="font-bold text-xs text-blue-900">Automated Resort Notification Dispatched</h4>
              <p className="text-slate-600 text-xs mt-0.5">
                Target: <span className="font-bold text-slate-850">{notificationPreview.guestName}</span> &lt;{notificationPreview.guestEmail}&gt;.
              </p>
              <blockquote className="text-xs bg-white/70 p-1.5 rounded-lg mt-1.5 border-l-2 border-blue-600 italic text-slate-600 max-w-xl">
                &quot;{notificationPreview.subject}&quot;
              </blockquote>
            </div>
          </div>
          <button 
            onClick={() => setNotificationPreview(null)}
            className="text-[11px] font-bold bg-white text-blue-850 border border-blue-200 px-2 py-0.8 rounded-lg hover:bg-blue-100 self-end md:self-center cursor-pointer"
          >
            Acknowledge Alert
          </button>
        </div>
      )}

      {/* Add New Room Booking Form */}
      {showAddForm && (
        <form onSubmit={handleSubmitBooking} className="bg-white p-3.5 rounded-lg border border-blue-600/30 shadow-xs space-y-4 animate-fade-in">
          <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
            <Calendar className="h-4 w-4 text-blue-600" />
            <h3 className="text-xs font-bold text-slate-900">Create Unified Resort Booking Record</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Guest Name */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Guest Primary Name <span className="text-red-500">*</span></label>
              <div className="relative">
                <User className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="text" 
                  value={guestName} 
                  onChange={e => setGuestName(e.target.value)}
                  placeholder="e.g. Lord Harrington" 
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                  required
                />
              </div>
            </div>

            {/* Email */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Email Address <span className="text-red-500">*</span></label>
              <div className="relative">
                <Mail className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="email" 
                  value={guestEmail} 
                  onChange={e => setGuestEmail(e.target.value)}
                  placeholder="name@noble.com" 
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                  required
                />
              </div>
            </div>

            {/* Phone */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Contact Phone Number</label>
              <div className="relative">
                <Phone className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="text" 
                  value={guestPhone} 
                  onChange={e => setGuestPhone(e.target.value)}
                  placeholder="+44 7911 110928" 
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {/* Booking Type */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Service Division</label>
              <select 
                value={bookingType}
                onChange={e => setBookingType(e.target.value as BookingType)}
                className="w-full text-xs px-2 py-1.5 rounded-lg border border-slate-205 bg-slate-50/50 focus:outline-none focus:border-slate-400"
              >
                <option value="Accommodation">Accommodation (Suite/Room)</option>
                <option value="Conferencing">Conferencing (Hall Select)</option>
                <option value="Meals">Meals (Dining Reservation)</option>
                <option value="Weddings">Weddings (Garden / Pavilion)</option>
                <option value="Parties">Parties (BBQ / Deck Lounge)</option>
                <option value="Photo Shoot">Photo Shoot (Scenic locations)</option>
                <option value="Pool">Pool (Poolside / Day Pass)</option>
                <option value="Boma">Boma (Fireside Dining)</option>
                <option value="Mini Island">Mini Island (Private Retreat)</option>
                <option value="Cafe">Cafe (Table Reservation)</option>
                <option value="Restaurant">Restaurant (Table Reservation)</option>
              </select>
            </div>

            {/* Spec details */}
            <div className="space-y-1 md:col-span-2">
              <label className="text-xs font-bold text-slate-500 block">Location Details / Spec Notes</label>
              <div className="relative">
                <MapPin className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="text" 
                  value={details}
                  onChange={e => setDetails(e.target.value)}
                  placeholder="e.g. Royal Suite 105, Garden Lawn B & Catering" 
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                />
              </div>
            </div>

            {/* Handled by Staff */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Assigned Staff Host</label>
              <select 
                value={assignedStaff}
                onChange={e => setAssignedStaff(e.target.value)}
                className="w-full text-xs px-2 py-1.5 rounded-lg border border-slate-205 bg-slate-50/50 focus:outline-none focus:border-slate-400"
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
              <label className="text-xs font-bold text-slate-500 block">Check-In / Start <span className="text-red-500">*</span></label>
              <input 
                type="date" 
                value={startDate} 
                onChange={e => setStartDate(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                required
              />
            </div>

            {/* End Date */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Check-Out / End <span className="text-red-500">*</span></label>
              <input 
                type="date" 
                value={endDate} 
                onChange={e => setEndDate(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                required
              />
            </div>

            {/* Pricing USD */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Pricing (USD Base) <span className="text-red-500">*</span></label>
              <div className="relative">
                <DollarSign className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="number" 
                  step="0.01"
                  value={priceUSD} 
                  onChange={e => setPriceUSD(e.target.value)}
                  placeholder="e.g. 1500.00" 
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                  required
                />
              </div>
            </div>

            {/* Charge Currency */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Billing Currency</label>
              <select 
                value={currency}
                onChange={e => setCurrency(e.target.value as CurrencyType)}
                className="w-full text-xs px-2 py-1.5 rounded-lg border border-slate-205 bg-slate-50/50 focus:outline-none focus:border-slate-400"
              >
                {rates.map(cur => (
                  <option key={cur.code} value={cur.code}>{cur.code} ({cur.symbol}) • Rate {cur.rate}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-205 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="text-xs font-bold tracking-tight bg-blue-600 border border-slate-950 hover:bg-slate-800 text-white px-4 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer"
            >
              <CalendarCheck2 className="h-3.5 w-3.5 text-blue-400" /> Confirm Booking & Alerts
            </button>
          </div>
        </form>
      )}
      {/* Live search & filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-sm space-y-2">
        <div className="flex flex-col lg:flex-row gap-2">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-2.5 h-4 w-4 text-blue-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search guest, email, facility, booking ID..."
              className="w-full text-sm pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-gradient-to-r from-blue-50/60 to-white focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer" title="Clear search">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <select
            value={activeFilter}
            onChange={e => { setActiveFilter(e.target.value as BookingType | 'ALL'); setFacilityFilter('ALL'); }}
            className={selectCls(activeFilter !== 'ALL')}
            title="Booking Department"
          >
            <option value="ALL">All departments</option>
            {deptOptions.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <select
            value={facilityFilter}
            onChange={e => setFacilityFilter(e.target.value)}
            className={`${selectCls(facilityFilter !== 'ALL')} lg:max-w-[220px]`}
            title="Facility / Suite"
          >
            <option value="ALL">All facilities / suites</option>
            {facilityOptions.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className={selectCls(statusFilter !== 'ALL')}
            title="Status"
          >
            <option value="ALL">All statuses</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Pending">Pending</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Showing <strong className="text-slate-800">{filteredBookings.length}</strong> of {bookings.length} bookings</span>
          <div className="flex items-center gap-3">
            {isFiltering && (
              <button onClick={clearFilters} className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer">Clear filters</button>
            )}
            <ViewToggle mode={viewMode} onChange={setViewMode} />
          </div>
        </div>
      </div>

      {/* Bookings Collection List Grid */}
      {filteredBookings.length === 0 ? (
        <div className="bg-white py-12 text-center border rounded-lg border-dashed border-slate-250 text-slate-400">
          <Calendar className="h-8 w-8 text-slate-300 mx-auto mb-2" />
          <h4 className="font-bold text-slate-800 text-xs">No Reservations Located</h4>
          <p className="text-xs text-slate-400 mt-0.5">Adjust search metrics or create a new booking above.</p>
        </div>
      ) : viewMode === 'list' ? (
        <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">ID</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Guest</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Department</th>
                <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Facility / Suite</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Schedule</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Host</th>
                <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap text-right">Total</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pg.pageItems.map(b => {
                const converted = convertCurrency(b.totalPriceUSD, b.currencyCharged, rates);
                const assignedName = staff.find(s => s.id === b.assignedStaffId)?.staffName || 'Unassigned';
                return (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-slate-400 whitespace-nowrap">{b.id}</td>
                    <td className="px-3 py-2">
                      <div className="font-bold text-slate-900">{b.guestName}</div>
                      <div className="text-[11px] text-slate-500 select-all">{b.guestEmail} · {b.guestPhone}</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-[11px] font-bold ${BOOKING_BADGE_COLORS[b.bookingType] || 'bg-slate-100 text-slate-700 border border-slate-200'}`}>
                        {getBookingTypeIcon(b.bookingType)}{b.bookingType}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-700">{b.details || 'General Ground Access'}</td>
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{b.startDate} to {b.endDate}</td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{assignedName}</td>
                    <td className="px-3 py-2 text-right font-bold text-slate-900 whitespace-nowrap">
                      ${b.totalPriceUSD.toLocaleString()}
                      {b.currencyCharged !== 'USD' && converted && <div className="text-[11px] text-blue-800">{b.currencyCharged} {converted.amount.toLocaleString()}</div>}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={b.status}
                        onChange={(e) => {
                          const newStat = e.target.value as any;
                          onUpdateBookingStatus(b.id, newStat);
                          const updatedNotification = triggerGuestNotification({ ...b, status: newStat }, "The Crescent Lifestyle Resort");
                          onTriggerNotificationLog(updatedNotification);
                          setNotificationPreview(updatedNotification);
                        }}
                        aria-label={`Status for ${b.guestName}`}
                        className={`text-[11px] font-bold p-1 rounded-lg focus:outline-none cursor-pointer ${getStatusBadgeClass(b.status)}`}
                      >
                        <option value="Pending">Pending</option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {pg.pageItems.map((b) => {
            const converted = convertCurrency(b.totalPriceUSD, b.currencyCharged, rates);
            const assignedName = staff.find(s => s.id === b.assignedStaffId)?.staffName || 'Unassigned';
            
            return (
              <div 
                key={b.id} 
                className={`bg-gradient-to-br ${BOOKING_COLORS[b.bookingType] || ''} to-white p-4 rounded-xl border border-slate-200/70 border-t-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3 group`}
              >
                {/* Header info */}
                <div className="space-y-1">
                  <div className="flex justify-between items-start">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded-lg text-[11px] font-bold ${
                      b.bookingType === 'Accommodation' ? 'bg-blue-50 text-blue-700 border border-blue-100/60' :
                      b.bookingType === 'Weddings' ? 'bg-pink-50 text-pink-700 border border-pink-100/60' :
                      b.bookingType === 'Conferencing' ? 'bg-purple-50 text-purple-700 border border-purple-100/60' :
                      b.bookingType === 'Photo Shoot' ? 'bg-amber-50 text-amber-705 border border-amber-100/60' :
                      b.bookingType === 'Parties' ? 'bg-orange-50 text-orange-700 border border-orange-100/60' :
                      BOOKING_BADGE_COLORS[b.bookingType] ||
                      'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}>
                      {getBookingTypeIcon(b.bookingType)}
                      {b.bookingType}
                    </span>
                    <span className="text-[11px] text-slate-400 block">{b.id}</span>
                  </div>

                  <div className="space-y-0.5">
                    <h3 className="text-xs font-bold text-slate-900 tracking-tight leading-tight">{b.guestName}</h3>
                    <p className="text-xs text-slate-500 flex items-center gap-1 select-all">
                      <Mail className="h-3 w-3 text-slate-400" /> {b.guestEmail}
                    </p>
                    <p className="text-xs text-slate-500 font-sans flex items-center gap-1 select-all">
                      <Phone className="h-3 w-3 text-slate-400" /> {b.guestPhone}
                    </p>
                  </div>
                </div>

                {/* Reservation particulars */}
                <div className="p-2 bg-slate-50/70 rounded-lg space-y-1.5 text-[13px] text-slate-650 border border-slate-150/40">
                  <div className="flex items-start gap-1">
                    <MapPin className="h-3 w-3 text-slate-400 mt-0.5 shrink-0" />
                    <span className="font-bold text-slate-700 text-[11px] select-all truncate">{b.details || 'General Ground Access'}</span>
                  </div>
                  <div className="flex items-center gap-1 text-slate-500 text-[11px]">
                    <Calendar className="h-3 w-3 text-slate-450" />
                    <span>{b.startDate} to {b.endDate}</span>
                  </div>
                  <div className="flex items-center gap-1 justify-between text-[11px] pt-1 border-t border-slate-200/50">
                    <span className="text-slate-455 text-[11px]">Assigned Host:</span>
                    <span className="text-slate-705 font-bold text-[11px]">{assignedName}</span>
                  </div>
                </div>

                {/* Pricing & State update triggers */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-150/60">
                  <div className="space-y-0.2">
                    <span className="text-[11px] text-slate-400 block">Total Ledger Amount</span>
                    <div className="flex items-baseline gap-0.5">
                      <span className="text-xs font-bold text-slate-900">${b.totalPriceUSD.toLocaleString()}</span>
                      {b.currencyCharged !== 'USD' && converted && (
                        <span className="text-[11px] text-blue-800 font-bold bg-blue-50 px-1 py-0.2 rounded-lg border border-blue-100/45">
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
                      className={`text-[11px] font-bold p-1 rounded-lg focus:outline-none cursor-pointer ${getStatusBadgeClass(b.status)}`}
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

      <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total}
        onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="bookings" />
    </div>
  );
}
