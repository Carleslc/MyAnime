const express = require('express');
const cors = require('cors');
const { createClient } = require('redis');
const { createCalendar } = require('./calendar');

const app = express();
app.use(cors());

let redis;
if (process.env.REDIS_HOST) {
  redis = createClient({
    socket: { host: process.env.REDIS_HOST, port: Number(process.env.REDIS_PORT || 6379) },
    password: process.env.REDIS_KEY,
    disableOfflineQueue: true,
  });
  redis.on('error', (error) => console.warn('Redis unavailable', error.message));
  redis.connect().catch((error) => console.warn(error.message));
}

const getCalendar = createCalendar(redis);

app.get('/', (req, res) => {
  res.send('<h2>MyAnime API</h2><a href="https://my-anime.netlify.app/">Go to the app</a>');
});

app.get('/calendar', async (req, res) => {
  try {
    const calendar = await getCalendar();
    res.set('Cache-Control', 'public, max-age=300').json(calendar);
  } catch (error) {
    console.error('Calendar refresh failed', error.message);
    res.status(503).json({ error: 'Calendar temporarily unavailable' });
  }
});

// The only server-side provider, Aniwatch, shut down.
app.get('/provider/:name', (req, res) => res.sendStatus(410));

const port = process.env.PORT || 3000;
app.listen(port, process.env.HOST, () => console.log(`Server is listening on ${port}`));
