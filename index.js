const functions = require('@google-cloud/functions-framework');
const { Firestore } = require('@google-cloud/firestore');
const { Storage } = require('@google-cloud/storage');

// Initialize Google Cloud services
const firestore = new Firestore();
const storage = new Storage();

const collectionName = 'books';
// Your bucket name from the screenshot
const bucketName = 'cit512-scratch-books-assign-kristopher'; 

functions.http('bookAppApi', async (req, res) => {
  // CORS configuration
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  // Extract ID from the URL path parameter (e.g., /books/12345 -> 12345)
  const pathParts = req.path.split('/').filter(Boolean);
  const pathId = pathParts.length > 0 ? pathParts[0] : null;

  try {
    // --- GET: Retrieve all books ---
    if (req.method === 'GET') {
      const snapshot = await firestore.collection(collectionName).get();
      const books = [];
      snapshot.forEach(doc => books.push({ id: doc.id, ...doc.data() }));
      return res.status(200).json(books);
    }

    // --- POST: Add a new book ---
    if (req.method === 'POST') {
      const { Title, Price, Genre, Image } = req.body;
      
      if (!Title || Price === undefined) {
        return res.status(400).json({ error: 'Title and Price are required.' });
      }

      const newBook = { Title, Price: Number(Price), Genre: Genre || '', Image: Image || '' };
      const docRef = await firestore.collection(collectionName).add(newBook);
      
      return res.status(201).json({ id: docRef.id, ...newBook });
    }

    // --- PUT: Update an existing book ---
    if (req.method === 'PUT') {
      const { id, Title, Price, Genre, Image } = req.body;
      const targetId = pathId || id; 

      if (!targetId) return res.status(400).json({ error: 'Book ID is required.' });
      if (!Title || Price === undefined) return res.status(400).json({ error: 'Title and Price are required.' });

      const docRef = firestore.collection(collectionName).doc(targetId);
      const doc = await docRef.get();
      
      if (!doc.exists) return res.status(404).json({ error: 'Book not found.' });

      const updatedBook = { Title, Price: Number(Price), Genre: Genre || '', Image: Image || '' };
      await docRef.update(updatedBook);
      
      return res.status(200).json({ id: targetId, ...updatedBook });
    }

    // --- DELETE: Remove a book and its image (Extra Credit) ---
    if (req.method === 'DELETE') {
      if (!pathId) return res.status(400).json({ error: 'Book ID required in path parameter.' });

      const docRef = firestore.collection(collectionName).doc(pathId);
      const doc = await docRef.get();

      if (!doc.exists) return res.status(404).json({ error: 'Book not found.' });

      const bookData = doc.data();
      await docRef.delete();

      // Extra Credit: Delete associated image from Cloud Storage
      if (bookData.Image) {
        try {
          await storage.bucket(bucketName).file(bookData.Image).delete();
          console.log(`Deleted image ${bookData.Image} from storage.`);
        } catch (storageErr) {
          console.error('Failed to delete image from storage:', storageErr);
        }
      }

      return res.status(200).json({ id: pathId, message: 'Book deleted successfully' });
    }

    // If method is not GET, POST, PUT, or DELETE
    return res.status(405).json({ error: 'Method Not Allowed' });

  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});