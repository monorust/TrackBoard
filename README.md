# RTLS Analytics Dashboard

A comprehensive web application for processing and analyzing RTLS (Real-Time Location System) CSV data files with multi-client database management, interactive visualization, and advanced performance reporting capabilities.

---

## Features

**Multi-Client Data Management** - Organize and manage location tracking data for multiple clients with separate databases, each with customized configurations and reporting parameters tailored to specific business needs.

**Automated Data Processing & Analytics** - Intelligent parsing and analysis of csv files with real-time calculation of performance metrics, event rates, and quality indicators.

**Interactive Dashboard & Reporting** - Dynamic data visualization with filtering, sorting, and custom alert systems that provide actionable insights for operational decision-making.

**Cross-Platform Compatibility** - Responsive web application that delivers consistent user experience across desktop, tablet, and mobile devices with comprehensive error handling and progress tracking.

---

## Tech Stack

- **Python 3.11**
- **FastAPI**
- **Pandas**
- **Pydantic**
- **React 18**
- **TypeScript**

---

## Getting Started

### Prerequisites

- [Docker](https://www.docker.com/) & Docker Compose installed

### Run the App

1. **Clone the repository**

   ```bash
   git clone https://github.com/MohamedAli-BenLtaief/MonitorDash.git
   ```

2. **Start the application and database with Docker Compose**

   ```bash
   docker-compose up
   ```

3. **The app will be accessible at http://localhost**