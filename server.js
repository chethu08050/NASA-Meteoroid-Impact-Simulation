const express = require('express');
const cors = require('cors');
const axios = require('axios');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 4001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// In-memory store for impact/near-miss events
const events = [];

// NASA NEO API configuration
const NASA_API_KEY = process.env.NASA_API_KEY || 'DEMO_KEY';
const NASA_NEO_API_BASE = 'https://api.nasa.gov/neo/rest/v1';

// Cache for NASA data (refresh every 5 minutes)
let nasaNeoCache = {
  data: null,
  lastFetch: 0,
  ttl: 5 * 60 * 1000 // 5 minutes
};

// NASA NEO API helper functions
async function fetchNasaNeoData() {
  try {
    const today = new Date().toISOString().split('T')[0];
    const response = await axios.get(`${NASA_NEO_API_BASE}/feed`, {
      params: {
        start_date: today,
        end_date: today,
        api_key: NASA_API_KEY
      }
    });
    
    return response.data;
  } catch (error) {
    console.error('Error fetching NASA NEO data:', error.message);
    return null;
  }
}

async function getCachedNasaData() {
  const now = Date.now();
  
  if (!nasaNeoCache.data || (now - nasaNeoCache.lastFetch) > nasaNeoCache.ttl) {
    console.log('Fetching fresh NASA NEO data...');
    nasaNeoCache.data = await fetchNasaNeoData();
    nasaNeoCache.lastFetch = now;
  }
  
  return nasaNeoCache.data;
}

// AI Risk Assessment function
function calculateRiskAssessment(asteroid) {
  const diameter = asteroid.estimated_diameter?.meters?.estimated_diameter_max || 0;
  const velocity = asteroid.close_approach_data?.[0]?.relative_velocity?.kilometers_per_second || 0;
  const missDistance = asteroid.close_approach_data?.[0]?.miss_distance?.kilometers || Infinity;
  
  // Risk scoring algorithm
  let riskScore = 0;
  let riskLevel = 'LOW';
  
  // Size factor (0-40 points)
  if (diameter > 1000) riskScore += 40;
  else if (diameter > 500) riskScore += 30;
  else if (diameter > 100) riskScore += 20;
  else if (diameter > 50) riskScore += 10;
  
  // Velocity factor (0-30 points)
  if (velocity > 20) riskScore += 30;
  else if (velocity > 15) riskScore += 20;
  else if (velocity > 10) riskScore += 10;
  
  // Distance factor (0-30 points)
  if (missDistance < 100000) riskScore += 30; // Very close
  else if (missDistance < 500000) riskScore += 20; // Close
  else if (missDistance < 1000000) riskScore += 10; // Moderate
  
  // Determine risk level
  if (riskScore >= 70) riskLevel = 'HIGH';
  else if (riskScore >= 40) riskLevel = 'MEDIUM';
  
  return {
    riskLevel,
    riskScore,
    diameter,
    velocity,
    missDistance,
    kineticEnergy: calculateKineticEnergy(diameter, velocity),
    damageRadius: calculateDamageRadius(diameter, velocity)
  };
}

function calculateKineticEnergy(diameter, velocity) {
  // Simplified kinetic energy calculation (kt TNT equivalent)
  const radius = diameter / 2;
  const volume = (4/3) * Math.PI * Math.pow(radius, 3);
  const density = 3000; // kg/m³ (typical asteroid density)
  const mass = volume * density;
  const velocityMs = velocity * 1000; // Convert km/s to m/s
  const keJoules = 0.5 * mass * Math.pow(velocityMs, 2);
  return keJoules / (4.184 * Math.pow(10, 12)); // Convert to kt TNT
}

function calculateDamageRadius(diameter, velocity) {
  // Simplified damage radius calculation (km)
  const ke = calculateKineticEnergy(diameter, velocity);
  return Math.pow(ke, 0.33) * 0.1; // Rough approximation
}

app.get('/health', (req, res) => {
  res.json({ 
    ok: true, 
    timestamp: new Date().toISOString(),
    nasaApiConnected: !!nasaNeoCache.data
  });
});

app.get('/events', (req, res) => {
  res.json({ events });
});

app.post('/events', (req, res) => {
  const { type, lat, lng, timestamp, size, velocity, riskLevel } = req.body || {};
  if (!type || typeof lat !== 'number' || typeof lng !== 'number') {
    return res.status(400).json({ error: 'type, lat, lng are required' });
  }
  const event = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    lat,
    lng,
    timestamp: typeof timestamp === 'number' ? timestamp : Date.now(),
    size: size || 0,
    velocity: velocity || 0,
    riskLevel: riskLevel || 'UNKNOWN'
  };
  events.push(event);
  res.status(201).json({ event });
});

// Optional: clear events
app.delete('/events', (req, res) => {
  events.length = 0;
  res.status(204).send();
});

// New NASA NEO API endpoints
app.get('/api/nasa/neo', async (req, res) => {
  try {
    const nasaData = await getCachedNasaData();
    if (!nasaData) {
      return res.status(503).json({ error: 'NASA API unavailable' });
    }
    
    // Process and enhance the data
    const processedAsteroids = nasaData.near_earth_objects[Object.keys(nasaData.near_earth_objects)[0]] || [];
    
    const enhancedAsteroids = processedAsteroids.map(asteroid => {
      const riskAssessment = calculateRiskAssessment(asteroid);
      return {
        id: asteroid.id,
        name: asteroid.name,
        diameter: asteroid.estimated_diameter?.meters?.estimated_diameter_max || 0,
        velocity: asteroid.close_approach_data?.[0]?.relative_velocity?.kilometers_per_second || 0,
        missDistance: asteroid.close_approach_data?.[0]?.miss_distance?.kilometers || 0,
        approachDate: asteroid.close_approach_data?.[0]?.close_approach_date || null,
        isHazardous: asteroid.is_potentially_hazardous_asteroid || false,
        riskAssessment
      };
    });
    
    res.json({
      elementCount: nasaData.element_count,
      asteroids: enhancedAsteroids,
      lastUpdated: nasaNeoCache.lastFetch
    });
  } catch (error) {
    console.error('Error processing NASA NEO data:', error);
    res.status(500).json({ error: 'Failed to process NASA data' });
  }
});

// Get high-risk asteroids only
app.get('/api/nasa/neo/high-risk', async (req, res) => {
  try {
    const nasaData = await getCachedNasaData();
    if (!nasaData) {
      return res.status(503).json({ error: 'NASA API unavailable' });
    }
    
    const processedAsteroids = nasaData.near_earth_objects[Object.keys(nasaData.near_earth_objects)[0]] || [];
    
    const highRiskAsteroids = processedAsteroids
      .map(asteroid => {
        const riskAssessment = calculateRiskAssessment(asteroid);
        return {
          id: asteroid.id,
          name: asteroid.name,
          diameter: asteroid.estimated_diameter?.meters?.estimated_diameter_max || 0,
          velocity: asteroid.close_approach_data?.[0]?.relative_velocity?.kilometers_per_second || 0,
          missDistance: asteroid.close_approach_data?.[0]?.miss_distance?.kilometers || 0,
          approachDate: asteroid.close_approach_data?.[0]?.close_approach_date || null,
          isHazardous: asteroid.is_potentially_hazardous_asteroid || false,
          riskAssessment
        };
      })
      .filter(asteroid => asteroid.riskAssessment.riskLevel === 'HIGH');
    
    res.json({
      count: highRiskAsteroids.length,
      asteroids: highRiskAsteroids,
      lastUpdated: nasaNeoCache.lastFetch
    });
  } catch (error) {
    console.error('Error processing high-risk NASA NEO data:', error);
    res.status(500).json({ error: 'Failed to process NASA data' });
  }
});

// Get statistics dashboard data
app.get('/api/dashboard/stats', async (req, res) => {
  try {
    const nasaData = await getCachedNasaData();
    const processedAsteroids = nasaData?.near_earth_objects?.[Object.keys(nasaData.near_earth_objects || {})[0]] || [];
    
    const stats = {
      totalEvents: events.length,
      impactEvents: events.filter(e => e.type === 'impact').length,
      nearMissEvents: events.filter(e => e.type === 'nearmiss').length,
      predictedEvents: events.filter(e => e.type === 'predicted').length,
      totalAsteroidsToday: processedAsteroids.length,
      hazardousAsteroids: processedAsteroids.filter(a => a.is_potentially_hazardous_asteroid).length,
      highRiskAsteroids: processedAsteroids.filter(a => {
        const risk = calculateRiskAssessment(a);
        return risk.riskLevel === 'HIGH';
      }).length,
      lastUpdated: new Date().toISOString()
    };
    
    res.json(stats);
  } catch (error) {
    console.error('Error generating dashboard stats:', error);
    res.status(500).json({ error: 'Failed to generate statistics' });
  }
});

// Simulate asteroid impact at specific coordinates
app.post('/api/simulate/impact', (req, res) => {
  const { lat, lng, size, velocity } = req.body;
  
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return res.status(400).json({ error: 'lat and lng are required numbers' });
  }
  
  // Calculate risk assessment for simulated impact
  const simulatedAsteroid = {
    estimated_diameter: { meters: { estimated_diameter_max: size || 50 } },
    close_approach_data: [{ 
      relative_velocity: { kilometers_per_second: velocity || 15 },
      miss_distance: { kilometers: 0 } // Direct impact
    }]
  };
  
  const riskAssessment = calculateRiskAssessment(simulatedAsteroid);
  
  const event = {
    id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: 'impact',
    lat,
    lng,
    timestamp: Date.now(),
    size: size || 50,
    velocity: velocity || 15,
    riskLevel: riskAssessment.riskLevel,
    riskAssessment
  };
  
  events.push(event);
  
  res.status(201).json({ event });
});

app.listen(PORT, () => {
  console.log(`Backend listening on http://127.0.0.1:${PORT}`);
});


