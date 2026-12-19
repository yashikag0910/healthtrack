import DoctorSummary from './components/DoctorSummary.jsx'
import Tracker from './components/Tracker.jsx'
import { hashFor, useRoute } from './route.js'
import './App.css'

// Picks the page from the URL. Changing patient or page just changes the
// hash, so the browser's back button and reloads behave as expected.
export default function App() {
  const { patientId, page } = useRoute()
  const goTo = (nextPatient, nextPage = page) => {
    window.location.hash = hashFor(nextPatient, nextPage)
  }

  if (page === 'summary') {
    return <DoctorSummary key={patientId} patientId={patientId} onPatientChange={(id) => goTo(id)} />
  }
  // key: a different patient gets a fresh Tracker, with nothing carried over.
  return <Tracker key={patientId} patientId={patientId} onPatientChange={(id) => goTo(id)} />
}
