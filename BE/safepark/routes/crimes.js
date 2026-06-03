const express = require('express');
const router = express.Router();
const axios = require('axios');

const CHICAGO_API = 'https://data.cityofchicago.org/resource/ijzp-q8t2.json';

const VEHICLE_CRIME_TYPES = [
  'MOTOR VEHICLE THEFT',
  'THEFT',
  'CRIMINAL DAMAGE',
  'BURGLARY',
];

const weightMap = {
  'MOTOR VEHICLE THEFT': 1.0,
  'BURGLARY': 0.8,
  'CRIMINAL DAMAGE': 0.6,
  'THEFT': 0.5,
};

function sinceDate(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('.')[0]; // e.g. 2026-03-01T07:24:00
}

// GET /api/crimes
router.get('/', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const limit = Math.min(parseInt(req.query.limit) || 500, 1000);
    const type = req.query.type;

    const typeFilter = type
      ? `AND upper(primary_type)='${type.toUpperCase()}'`
      : `AND primary_type IN (${VEHICLE_CRIME_TYPES.map(t => `'${t}'`).join(',')})`;

    const where = `date >= '${sinceDate(days)}'::floating_timestamp ${typeFilter} AND latitude IS NOT NULL`;

    console.log('GET / where:', where);

    const response = await axios.get(CHICAGO_API, {
      params: {
        $where: where,
        $limit: limit,
        $order: 'date DESC',
        $select: 'id,date,primary_type,description,block,latitude,longitude,location_description',
      },
    });

    const crimes = response.data.map(c => ({
      id: c.id,
      date: c.date,
      type: c.primary_type,
      description: c.description,
      block: c.block,
      lat: parseFloat(c.latitude),
      lng: parseFloat(c.longitude),
      locationDesc: c.location_description,
    }));

    res.json({ count: crimes.length, crimes });
  } catch (err) {
    console.error('Crime API error:', err.message);
    console.error('Response data:', err.response?.data);
    res.status(500).json({ error: 'Failed to fetch crime data' });
  }
});

// GET /api/crimes/heatmap
router.get('/heatmap', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const limit = Math.min(parseInt(req.query.limit) || 1000, 2000);

    const where = `date >= '${sinceDate(days)}'::floating_timestamp AND primary_type IN (${VEHICLE_CRIME_TYPES.map(t => `'${t}'`).join(',')}) AND latitude IS NOT NULL`;

    console.log('GET /heatmap where:', where);

    const response = await axios.get(CHICAGO_API, {
      params: {
        $where: where,
        $limit: limit,
        $select: 'latitude,longitude,primary_type',
      },
    });

    const points = response.data.map(c => ({
      lat: parseFloat(c.latitude),
      lng: parseFloat(c.longitude),
      weight: weightMap[c.primary_type] || 0.5,
    }));

    res.json({ count: points.length, points });
  } catch (err) {
    console.error('Heatmap API error:', err.message);
    console.error('Response data:', err.response?.data);
    res.status(500).json({ error: 'Failed to fetch heatmap data' });
  }
});

module.exports = router;