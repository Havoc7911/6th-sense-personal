import { useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import DataBanner from './DataBanner';
import QuickServiceLauncher from './QuickServiceLauncher';
import CircuitBackdrop from './CircuitBackdrop';

export default function Layout({ children }) {
  const location = useLocation();
  const isTechPortal =
    location.pathname.startsWith('/tech') || location.pathname === '/login';

  return (
    <div className="layout">
      <CircuitBackdrop />
      <DataBanner />
      <Navbar />
      <main className="main-content">
        {children}
      </main>
      {!isTechPortal && <Footer />}
      <QuickServiceLauncher />
    </div>
  );
}
