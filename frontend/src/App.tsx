import { useState } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { CssBaseline, Box } from '@mui/material';
import { Toaster } from 'react-hot-toast';
import { AppProvider } from './context/AppContext';
import SessionWrapper from './components/SessionWrapper';
import Navigation, { TabValue } from './components/Navigation';
import ErrorBoundary from './components/ErrorBoundary';

import { 
  UploadTab, 
  RawDataTab, 
  ReportTab, 
  MainTab,
} from './components/tabs';

// Create Material-UI theme with Poppins font and green/white color scheme
const theme = createTheme({
  palette: {
    primary: {
      main: '#2e7d32', // Dark green
      dark: '#1b5e20', // Darker green
      light: '#4caf50', // Lighter green
    },
    secondary: {
      main: '#66bb6a', // Medium green
      dark: '#388e3c',
      light: '#81c784',
    },
    background: {
      default: '#ffffff', // White background
      paper: '#ffffff',
    },
    text: {
      primary: '#1b5e20', // Dark green text
      secondary: '#2e7d32',
    },
  },
  typography: {
    fontFamily: '"Poppins", "Roboto", "Helvetica", "Arial", sans-serif',
    h1: {
      fontFamily: '"Poppins", sans-serif',
      fontWeight: 600,
    },
    h2: {
      fontFamily: '"Poppins", sans-serif',
      fontWeight: 600,
    },
    h3: {
      fontFamily: '"Poppins", sans-serif',
      fontWeight: 600,
    },
    h4: {
      fontFamily: '"Poppins", sans-serif',
      fontWeight: 600,
    },
    h5: {
      fontFamily: '"Poppins", sans-serif',
      fontWeight: 600,
    },
    h6: {
      fontFamily: '"Poppins", sans-serif',
      fontWeight: 600,
    },
    button: {
      fontFamily: '"Poppins", sans-serif',
      fontWeight: 500,
      textTransform: 'none', // Prevent uppercase transformation
    },
  },
  components: {
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: '#1b5e20', // Dark green app bar
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          boxShadow: '0 2px 8px rgba(46, 125, 50, 0.1)', // Green-tinted shadow
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          fontFamily: '"Poppins", sans-serif',
          fontWeight: 500,
          textTransform: 'none',
        },
      },
    },
  },
});

function App() {
  const [currentTab, setCurrentTab] = useState<TabValue>('config');

  const handleTabChange = (tab: TabValue) => {
    setCurrentTab(tab);
  };

  const renderTabContent = () => {
    switch (currentTab) {
      case 'upload':
        return <UploadTab />;
      case 'raw-data':
        return <RawDataTab />;
      case 'report':
        return <ReportTab />;
      case 'config':
        return <MainTab />;
      default:
        return <UploadTab />;
    }
  };

  return (
    <ErrorBoundary>
      <AppProvider>
        <SessionWrapper>
          <ThemeProvider theme={theme}>
            <CssBaseline />
            <Toaster
              position="top-center"
              toastOptions={{
                duration: 4000,
                style: {
                  background: '#fff',
                  color: '#1b5e20',
                  border: '1px solid #2e7d32',
                  borderRadius: '8px',
                  fontFamily: '"Poppins", sans-serif',
                },
                success: {
                  iconTheme: {
                    primary: '#2e7d32',
                    secondary: '#fff',
                  },
                },
                error: {
                  iconTheme: {
                    primary: '#d32f2f',
                    secondary: '#fff',
                  },
                },
              }}
            />
            <Box sx={{ flexGrow: 1, minHeight: '100vh', backgroundColor: '#ffffff' }}>
              <Navigation currentTab={currentTab} onTabChange={handleTabChange} />
              <Box component="main">
                <ErrorBoundary>
                  {renderTabContent()}
                </ErrorBoundary>
              </Box>
            </Box>
          </ThemeProvider>
        </SessionWrapper>
      </AppProvider>
    </ErrorBoundary>
  );
}

export default App;