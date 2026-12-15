# Noor Foods

Noor Foods is a FastAPI service with a browser-based administration dashboard
for products, categories, suppliers, and customer orders.

## Run locally on Windows

1. Make sure PostgreSQL is running and contains the Noor Foods tables and
   reference data used by the API. The default connection is
   `postgresql+psycopg://postgres:postgres@localhost:5433/noor_foods`.
2. If your database uses another connection, create a `.env` file in this
   directory with:

   ```dotenv
   DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:PORT/DATABASE
   ```

3. Install the project and apply its Alembic migrations:

   ```powershell
   uv sync
   uv run alembic upgrade head
   ```

4. Start the API server in a terminal:

   ```powershell
   uv run fastapi dev .\src\noor_foods_api\main.py
   ```

5. To use the dashboard through VS Code Live Server, right-click
   `frontend\index.html` and select **Open with Live Server**. The API server
   must remain running on port 8000. Live Server pages on `localhost` or
   `127.0.0.1` automatically send API requests to that server.

   Alternatively, open <http://127.0.0.1:8000/> to serve the dashboard and API
   from one server. API documentation is available at
   <http://127.0.0.1:8000/docs>.

The current Alembic history contains the rider-shifts migrations; the
database's core Noor Foods schema must already exist.

## Dashboard features

- View live product, category, and order totals.
- Search and filter products, then create, edit, or delete them.
- Deleting products removes them from inventory while preserving historical
  order lines and reviews with the saved product name; order quantities and
  prices remain unchanged.
- Show product images referenced by `image_path` and open each product's detail
  page from its product card.
- Create, rename, and delete product categories.
- Create, edit, and delete suppliers. Suppliers referenced by products cannot
  be deleted.
- Search for a customer, create an order with one or more products, update its
  status, and delete it.
- View live product, category, and order totals.

Order item prices are copied from each product's current price. Creating an
order does not change stock levels. Deleting an order also deletes its order
items and any associated payment records, as configured by the database's
cascade constraints; the dashboard asks for confirmation before deleting.

Product creation requires an existing category and supplier. Deleting a
category that is still referenced by products is rejected by the database and
reported in the dashboard.

Product image files must be placed in `frontend/static/images`. Store a
relative filename or path in `products.image_path`, such as
`images/Barger.png`; the API serves only files from that approved image folder.
Clicking a product image or name opens `product-details.html` with the
product's database details.