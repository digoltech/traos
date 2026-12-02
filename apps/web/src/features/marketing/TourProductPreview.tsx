import {
  ArrowUpRight,
  CalendarDays,
  LayoutGrid,
  MapPin,
  Route,
  Ticket,
  Users,
  Wallet,
  Settings2,
  ChevronRight,
  Check,
  BedDouble,
  Mountain,
  Sun,
  BusFront,
} from "lucide-react";

/** Static, illustrative product views. All figures are example data, not customer results. */
export function TourWorkspacePreview() {
  return (
    <figure
      className="tl-workspace"
      aria-label="Illustrative Traos tour workspace with example data"
    >
      <figcaption className="tl-window-bar">
        <span>
          <i />
          <i />
          <i />
        </span>
        <span>Traos / Agency workspace</span>
        <span>Example data</span>
      </figcaption>
      <div className="tl-workspace-body">
        <div className="tl-demo-sidebar" aria-hidden="true">
          <strong>
            <Route size={22} /> traos<span>.</span>
          </strong>
          <small>WORKSPACE</small>
          {[
            [LayoutGrid, "Overview"],
            [Route, "Tours & trips"],
            [Ticket, "Bookings"],
            [Users, "Customers"],
            [Wallet, "Finance"],
          ].map(([Icon, label]) => {
            const PreviewIcon = Icon as typeof Route;
            return (
              <div
                key={String(label)}
                className={label === "Tours & trips" ? "is-selected" : ""}
              >
                <PreviewIcon size={15} />
                <span>{String(label)}</span>
              </div>
            );
          })}
          <div className="tl-demo-settings">
            <Settings2 size={15} />
            <span>Settings</span>
          </div>
          <div className="tl-demo-owner">
            <span>SA</span>
            <p>
              Sample agency<small>Agency owner</small>
            </p>
          </div>
        </div>
        <div className="tl-demo-main">
          <div className="tl-demo-breadcrumb">
            Workspace <ChevronRight size={11} /> Tours & trips
          </div>
          <div className="tl-demo-heading">
            <div>
              <h3>Your next departures</h3>
              <p>Every tour, ready for the next step.</p>
            </div>
            <span className="tl-demo-add" aria-hidden="true">
              + Add tour
            </span>
          </div>
          <div className="tl-demo-stats">
            <div>
              <span>Upcoming tours</span>
              <strong>03</strong>
              <small>Scheduled departures</small>
            </div>
            <div>
              <span>Travellers booked</span>
              <strong>48</strong>
              <small>Across these tours</small>
            </div>
            <div>
              <span>Collection records</span>
              <strong>₹1,44,000</strong>
              <small>Recorded payments</small>
            </div>
          </div>
          <div className="tl-demo-list-heading">
            <strong>Upcoming tours</strong>
            <span>
              All departures <ChevronRight size={11} />
            </span>
          </div>
          <div className="tl-demo-tour">
            <span className="tl-tour-art tl-tour-art-mountain">
              <Mountain size={26} strokeWidth={1} />
            </span>
            <div>
              <h4>Manali mountain escape</h4>
              <span>
                <MapPin size={10} /> Delhi → Manali
              </span>
              <small>12 Dec · 5 days / 4 nights</small>
            </div>
            <div className="tl-demo-capacity">
              <span>18 / 30</span>
              <small>travellers</small>
            </div>
            <span className="tl-demo-status">Scheduled</span>
          </div>
          <div className="tl-demo-tour">
            <span className="tl-tour-art tl-tour-art-sun">
              <Sun size={25} strokeWidth={1} />
            </span>
            <div>
              <h4>Rajasthan heritage trail</h4>
              <span>
                <MapPin size={10} /> Jaipur → Udaipur
              </span>
              <small>16 Dec · 4 days / 3 nights</small>
            </div>
            <div className="tl-demo-capacity">
              <span>16 / 24</span>
              <small>travellers</small>
            </div>
            <span className="tl-demo-status">Scheduled</span>
          </div>
          <div className="tl-demo-tour">
            <span className="tl-tour-art tl-tour-art-route">
              <Route size={25} strokeWidth={1} />
            </span>
            <div>
              <h4>Udaipur weekend</h4>
              <span>
                <MapPin size={10} /> Ahmedabad → Udaipur
              </span>
              <small>19 Dec · 3 days / 2 nights</small>
            </div>
            <div className="tl-demo-capacity">
              <span>14 / 24</span>
              <small>travellers</small>
            </div>
            <span className="tl-demo-status">Scheduled</span>
          </div>
          <div className="tl-demo-foot">
            <Check size={12} />
            <span>Tour plans, bookings and collection records. Connected.</span>
          </div>
        </div>
      </div>
    </figure>
  );
}

export function TourItineraryPreview() {
  return (
    <figure className="tl-itinerary">
      <figcaption>
        <span>
          <CalendarDays size={14} /> Tour itinerary
        </span>
        <span>Example tour</span>
      </figcaption>
      <div className="tl-itinerary-content">
        <div className="tl-itinerary-top">
          <span className="tl-tour-code">TOUR PACKAGE</span>
          <span className="tl-demo-status">Scheduled</span>
        </div>
        <h3>Udaipur weekend</h3>
        <p className="tl-itinerary-route">
          <MapPin size={14} /> Ahmedabad → Udaipur
        </p>
        <div className="tl-itinerary-meta">
          <span>
            <CalendarDays size={14} /> 19–21 Dec
          </span>
          <span>
            <Users size={14} /> 24 travellers
          </span>
        </div>
        <div className="tl-itinerary-days">
          {[
            {
              day: "01",
              title: "The journey begins",
              location: "Depart Ahmedabad · Arrive in Udaipur",
              icon: BusFront,
              tag: "Travel & hotel check-in",
            },
            {
              day: "02",
              title: "A day in the City of Lakes",
              location: "City Palace · Lake Pichola",
              icon: Mountain,
              tag: "Sightseeing & activities",
            },
            {
              day: "03",
              title: "One last view, then home",
              location: "Breakfast · Return to Ahmedabad",
              icon: BedDouble,
              tag: "Meal & return journey",
            },
          ].map(({ day, title, location, icon: Icon, tag }) => (
            <div className="tl-itinerary-day" key={day}>
              <span className="tl-day-number">Day {day}</span>
              <div>
                <h4>{title}</h4>
                <p>{location}</p>
                <span className="tl-itinerary-tag">
                  <Icon size={12} /> {tag}
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="tl-itinerary-bottom">
          <span>
            <Check size={14} /> One tour. Every detail together.
          </span>
          <ArrowUpRight size={18} aria-hidden="true" />
        </div>
      </div>
    </figure>
  );
}
