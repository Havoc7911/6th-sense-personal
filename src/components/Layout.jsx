import Navbar from './Navbar';
import Footer from './Footer';
import DataBanner from './DataBanner';
import QuickServiceLauncher from './QuickServiceLauncher';

export default function Layout({ children }) {
  return (
    <div className="layout">
      <DataBanner />
      <Navbar />
      <main className="main-content">
        {children}
      </main>
      <Footer />
      <QuickServiceLauncher />
    </div>
  );
}
