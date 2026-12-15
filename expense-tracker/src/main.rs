use actix_cors::Cors;
use actix_web::{http, web, App, HttpResponse, HttpServer, Responder};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use uuid::Uuid;

#[derive(Serialize, Deserialize)]
struct Expense {
    id: String,
    description: String,
    amount: f64,
    category: String,
    date: NaiveDate,
}

struct AppState {
    expenses: Mutex<Vec<Expense>>,
    file_path: String,
}

#[derive(Deserialize)]
struct CreateExpense {
    description: String,
    amount: f64,
    category: String,
    date: NaiveDate,
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    let file_path = "expenses.json".to_string();

    let initial_expenses = match tokio::fs::read(&file_path).await {
        Ok(contents) => serde_json::from_slice(&contents).unwrap_or_default(),
        Err(_) => Vec::new(),
    };

    let state = web::Data::new(AppState {
        expenses: Mutex::new(initial_expenses),
        file_path,
    });

    HttpServer::new(move || {
        App::new()
            .wrap(
                Cors::default()
                    .allowed_origin("http://localhost:3000")
                    .allowed_methods(vec!["GET", "POST","DELETE", "OPTIONS"])
                    .allowed_headers(vec![http::header::CONTENT_TYPE])
                    .max_age(3600),
            )
            .app_data(app_state.clone())
            .route("/expenses", web::get().to(get_expenses))
            .route("/expenses", web::post().to(add_expense))
            .route("/expenses/{id}", web::delete().to(delete_expense))
            .route("/expenses/io", web::get().to(read_expenese))
            .route("/expenses/io", web::post().to(write_expenses))
    })
    .bind(("127.0.0.1", 8080))?
    .run()
    .await
}

async fn get_expenses(data: web::Data<AppState>) -> impl Responder {
    let expenses = data.expenses.lock().unwrap();
    HttpResponse::Ok().json(&*expenses)
}

async fn add_expense(
    data: web::Data<AppState>,
    expense: web::Json<CreateExpense>,
) -> impl Responder {
    let mut expenses = data.expenses.lock().unwrap();

    let new_expense = Expense {
        id: Uuid::new_v4().to_string(),
        description: expense.description.clone(),
        amount: expense.amount,
        category: expense.category.clone(),
        date: expense.date,
    };

    expenses.push(new_expense);
    HttpResponse::Created().finish()
}


async fn read_expenses(state: web::Data<AppState>) -> Result<HttpResponse> {
    let expenses = state
        .expenses
        .lock()
        .map_err(error::ErrorInternalServerError)?;

    Ok(HttpResponse::Ok().json(&*expenses))
}

async fn write_expenses(
    state: web::Data<AppState>,
    expenses: web::Json<Vec<Value>>,
) -> Result<HttpResponse> {
    let json = serde_json::to_vec_pretty(&*expenses)
        .map_err(error::ErrorInternalServerError)?;

    tokio::fs::write(&state.file_path, json)
        .await
        .map_err(error::ErrorInternalServerError)?;

    let mut stored = state
        .expenses
        .lock()
        .map_err(error::ErrorInternalServerError)?;

    *stored = expenses.into_inner();

    Ok(HttpResponse::Ok().json(&*stored))
}

async fn delete_expense(
    data: web::Data<AppState>,
    path: web::Path<String>,
) -> impl Responder {
    let id = path.into_inner();
    let mut expenses = data.expenses.lock().unwrap();
    let original_len = expenses.len();

    expenses.retain(|expense| expense.id != id);

    if expenses.len() == original_len {
        return HttpResponse::NotFound().body("Expense not found");
    }

    HttpResponse::NoContent().finish()
}

