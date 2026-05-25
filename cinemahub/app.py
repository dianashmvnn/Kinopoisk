from flask import Flask, render_template, request, jsonify, redirect, url_for, session, send_from_directory, Response
from flask_sqlalchemy import SQLAlchemy
from flask_bcrypt import Bcrypt
from functools import wraps
import os, uuid, json, mimetypes
from datetime import datetime, timedelta

app = Flask(__name__)
app.secret_key = 'cinemahub-secret-key-2024'
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///cinemahub.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['UPLOAD_FOLDER'] = 'static/videos'
app.config['POSTER_FOLDER'] = 'static/posters'

db = SQLAlchemy(app)
bcrypt = Bcrypt(app)

# ─── MODELS ───────────────────────────────────────────────────────────────────

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password = db.Column(db.String(200), nullable=False)
    avatar = db.Column(db.String(200), default='')
    subscription = db.Column(db.String(20), default='free')  # free, basic, premium
    sub_expires = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    watchlist = db.relationship('WatchlistItem', backref='user', lazy=True)
    reviews = db.relationship('Review', backref='user', lazy=True)

class Movie(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    title_en = db.Column(db.String(200), default='')
    year = db.Column(db.Integer)
    description = db.Column(db.Text, default='')
    poster = db.Column(db.String(300), default='')
    video_file = db.Column(db.String(300), default='')
    trailer_url = db.Column(db.String(300), default='')
    genre = db.Column(db.String(200), default='')
    country = db.Column(db.String(100), default='')
    director = db.Column(db.String(200), default='')
    actors = db.Column(db.Text, default='')
    duration = db.Column(db.Integer, default=0)  # minutes
    rating_kp = db.Column(db.Float, default=0.0)
    rating_imdb = db.Column(db.Float, default=0.0)
    age_rating = db.Column(db.String(10), default='16+')
    is_premium = db.Column(db.Boolean, default=False)
    views = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    reviews = db.relationship('Review', backref='movie', lazy=True)
    watchlist = db.relationship('WatchlistItem', backref='movie', lazy=True)

class Review(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    movie_id = db.Column(db.Integer, db.ForeignKey('movie.id'), nullable=False)
    rating = db.Column(db.Integer, nullable=False)  # 1-10
    text = db.Column(db.Text, default='')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class WatchlistItem(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    movie_id = db.Column(db.Integer, db.ForeignKey('movie.id'), nullable=False)
    added_at = db.Column(db.DateTime, default=datetime.utcnow)

class Payment(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    plan = db.Column(db.String(20))
    amount = db.Column(db.Float)
    card_last4 = db.Column(db.String(4), default='')
    status = db.Column(db.String(20), default='success')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

# ─── HELPERS ──────────────────────────────────────────────────────────────────

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({'error': 'Unauthorized'}), 401
        return f(*args, **kwargs)
    return decorated

def get_current_user():
    if 'user_id' in session:
        return User.query.get(session['user_id'])
    return None

def movie_to_dict(m, short=False):
    d = {
        'id': m.id,
        'title': m.title,
        'title_en': m.title_en,
        'year': m.year,
        'poster': m.poster,
        'genre': m.genre,
        'rating_kp': m.rating_kp,
        'rating_imdb': m.rating_imdb,
        'duration': m.duration,
        'age_rating': m.age_rating,
        'is_premium': m.is_premium,
        'views': m.views,
        'country': m.country,
    }
    if not short:
        d.update({
            'description': m.description,
            'director': m.director,
            'actors': m.actors,
            'trailer_url': m.trailer_url,
            'has_video': bool(m.video_file),
        })
    return d

# ─── AUTH ROUTES ──────────────────────────────────────────────────────────────

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    if User.query.filter_by(email=data['email']).first():
        return jsonify({'error': 'Email уже используется'}), 400
    if User.query.filter_by(username=data['username']).first():
        return jsonify({'error': 'Имя пользователя занято'}), 400
    pw = bcrypt.generate_password_hash(data['password']).decode('utf-8')
    user = User(username=data['username'], email=data['email'], password=pw)
    db.session.add(user)
    db.session.commit()
    session['user_id'] = user.id
    return jsonify({'ok': True, 'user': {'id': user.id, 'username': user.username, 'subscription': user.subscription}})

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    user = User.query.filter_by(email=data['email']).first()
    if not user or not bcrypt.check_password_hash(user.password, data['password']):
        return jsonify({'error': 'Неверный email или пароль'}), 401
    session['user_id'] = user.id
    return jsonify({'ok': True, 'user': {'id': user.id, 'username': user.username, 'subscription': user.subscription}})

@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'ok': True})

@app.route('/api/me')
def me():
    user = get_current_user()
    if not user:
        return jsonify({'user': None})
    return jsonify({'user': {
        'id': user.id,
        'username': user.username,
        'email': user.email,
        'subscription': user.subscription,
        'sub_expires': user.sub_expires.isoformat() if user.sub_expires else None,
        'avatar': user.avatar,
    }})

# ─── MOVIES ROUTES ────────────────────────────────────────────────────────────

@app.route('/api/movies')
def movies():
    q = request.args.get('q', '')
    genre = request.args.get('genre', '')
    sort = request.args.get('sort', 'rating')
    page = int(request.args.get('page', 1))
    per_page = 20

    query = Movie.query
    if q:
        query = query.filter(Movie.title.ilike(f'%{q}%'))
    if genre:
        query = query.filter(Movie.genre.ilike(f'%{genre}%'))
    if sort == 'rating':
        query = query.order_by(Movie.rating_kp.desc())
    elif sort == 'year':
        query = query.order_by(Movie.year.desc())
    elif sort == 'views':
        query = query.order_by(Movie.views.desc())

    total = query.count()
    items = query.offset((page-1)*per_page).limit(per_page).all()
    return jsonify({
        'movies': [movie_to_dict(m, short=True) for m in items],
        'total': total,
        'pages': (total + per_page - 1) // per_page,
        'page': page,
    })

@app.route('/api/movies/featured')
def featured():
    top = Movie.query.order_by(Movie.rating_kp.desc()).limit(5).all()
    new = Movie.query.order_by(Movie.year.desc(), Movie.id.desc()).limit(10).all()
    popular = Movie.query.order_by(Movie.views.desc()).limit(10).all()
    return jsonify({
        'featured': [movie_to_dict(m) for m in top],
        'new': [movie_to_dict(m, short=True) for m in new],
        'popular': [movie_to_dict(m, short=True) for m in popular],
    })

@app.route('/api/movies/<int:mid>')
def movie_detail(mid):
    m = Movie.query.get_or_404(mid)
    reviews = []
    for r in Review.query.filter_by(movie_id=mid).order_by(Review.created_at.desc()).limit(10).all():
        u = User.query.get(r.user_id)
        reviews.append({'id': r.id, 'username': u.username, 'rating': r.rating, 'text': r.text,
                        'created_at': r.created_at.isoformat()})
    user = get_current_user()
    in_watchlist = False
    user_review = None
    if user:
        in_watchlist = bool(WatchlistItem.query.filter_by(user_id=user.id, movie_id=mid).first())
        ur = Review.query.filter_by(user_id=user.id, movie_id=mid).first()
        if ur:
            user_review = {'rating': ur.rating, 'text': ur.text}
    d = movie_to_dict(m)
    d['reviews'] = reviews
    d['in_watchlist'] = in_watchlist
    d['user_review'] = user_review
    return jsonify(d)

@app.route('/api/movies/<int:mid>/watch')
@login_required
def watch_movie(mid):
    m = Movie.query.get_or_404(mid)
    user = get_current_user()
    # Check premium
    if m.is_premium and user.subscription == 'free':
        return jsonify({'error': 'premium_required'}), 403
    m.views += 1
    db.session.commit()
    return jsonify({'video_url': f'/static/videos/{m.video_file}', 'title': m.title})

@app.route('/api/movies/<int:mid>/review', methods=['POST'])
@login_required
def add_review(mid):
    data = request.json
    user = get_current_user()
    existing = Review.query.filter_by(user_id=user.id, movie_id=mid).first()
    if existing:
        existing.rating = data['rating']
        existing.text = data.get('text', '')
    else:
        r = Review(user_id=user.id, movie_id=mid, rating=data['rating'], text=data.get('text', ''))
        db.session.add(r)
    db.session.commit()
    return jsonify({'ok': True})

# ─── WATCHLIST ────────────────────────────────────────────────────────────────

@app.route('/api/watchlist', methods=['GET'])
@login_required
def get_watchlist():
    user = get_current_user()
    items = WatchlistItem.query.filter_by(user_id=user.id).order_by(WatchlistItem.added_at.desc()).all()
    return jsonify({'movies': [movie_to_dict(Movie.query.get(i.movie_id), short=True) for i in items]})

@app.route('/api/watchlist/<int:mid>', methods=['POST', 'DELETE'])
@login_required
def toggle_watchlist(mid):
    user = get_current_user()
    existing = WatchlistItem.query.filter_by(user_id=user.id, movie_id=mid).first()
    if request.method == 'POST':
        if not existing:
            db.session.add(WatchlistItem(user_id=user.id, movie_id=mid))
            db.session.commit()
        return jsonify({'ok': True, 'in_watchlist': True})
    else:
        if existing:
            db.session.delete(existing)
            db.session.commit()
        return jsonify({'ok': True, 'in_watchlist': False})

# ─── PAYMENT (MOCK) ───────────────────────────────────────────────────────────

PLANS = {
    'basic': {'name': 'Базовый', 'price': 199, 'days': 30},
    'premium': {'name': 'Премиум', 'price': 399, 'days': 30},
    'premium_year': {'name': 'Премиум Годовой', 'price': 2990, 'days': 365},
}

@app.route('/api/plans')
def get_plans():
    return jsonify(PLANS)

@app.route('/api/subscribe', methods=['POST'])
@login_required
def subscribe():
    data = request.json
    plan = data.get('plan')
    card = data.get('card', '0000')
    if plan not in PLANS:
        return jsonify({'error': 'Неверный план'}), 400
    user = get_current_user()
    info = PLANS[plan]
    sub_type = 'premium' if 'premium' in plan else 'basic'
    user.subscription = sub_type
    user.sub_expires = datetime.utcnow() + timedelta(days=info['days'])
    payment = Payment(user_id=user.id, plan=plan, amount=info['price'], card_last4=card[-4:])
    db.session.add(payment)
    db.session.commit()
    return jsonify({'ok': True, 'subscription': sub_type, 'expires': user.sub_expires.isoformat()})

# ─── ADMIN ────────────────────────────────────────────────────────────────────

@app.route('/api/admin/movies', methods=['POST'])
@login_required
def add_movie():
    user = get_current_user()
    if user.id != 1:  # Only first user is admin
        return jsonify({'error': 'Forbidden'}), 403
    data = request.json
    m = Movie(
        title=data['title'], title_en=data.get('title_en', ''),
        year=data.get('year', 2024), description=data.get('description', ''),
        poster=data.get('poster', ''), video_file=data.get('video_file', ''),
        genre=data.get('genre', ''), country=data.get('country', ''),
        director=data.get('director', ''), actors=data.get('actors', ''),
        duration=data.get('duration', 0), rating_kp=data.get('rating_kp', 0),
        rating_imdb=data.get('rating_imdb', 0), age_rating=data.get('age_rating', '16+'),
        is_premium=data.get('is_premium', False), trailer_url=data.get('trailer_url', ''),
    )
    db.session.add(m)
    db.session.commit()
    return jsonify({'ok': True, 'id': m.id})

@app.route('/api/admin/movies/<int:mid>', methods=['PUT', 'DELETE'])
@login_required
def manage_movie(mid):
    user = get_current_user()
    if user.id != 1:
        return jsonify({'error': 'Forbidden'}), 403
    m = Movie.query.get_or_404(mid)
    if request.method == 'DELETE':
        db.session.delete(m)
        db.session.commit()
        return jsonify({'ok': True})
    data = request.json
    for field in ['title','title_en','year','description','poster','video_file','genre',
                  'country','director','actors','duration','rating_kp','rating_imdb',
                  'age_rating','is_premium','trailer_url']:
        if field in data:
            setattr(m, field, data[field])
    db.session.commit()
    return jsonify({'ok': True})

# ─── STATIC PAGES ─────────────────────────────────────────────────────────────

@app.route('/')
@app.route('/<path:path>')
def index(path=''):
    return render_template('index.html')

@app.route('/static/videos/<path:filename>')
def serve_video(filename):
    """Stream video with Range request support (needed for seeking/scrubbing)."""
    video_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(video_path):
        return '', 404

    file_size = os.path.getsize(video_path)
    mime_type, _ = mimetypes.guess_type(video_path)
    mime_type = mime_type or 'video/mp4'

    range_header = request.headers.get('Range', None)
    if not range_header:
        # No range: serve whole file
        def generate_full():
            with open(video_path, 'rb') as f:
                while chunk := f.read(1024 * 1024):
                    yield chunk
        return Response(generate_full(), status=200,
                        headers={'Content-Type': mime_type,
                                 'Content-Length': str(file_size),
                                 'Accept-Ranges': 'bytes'})

    # Parse Range header: bytes=start-end
    byte_range = range_header.replace('bytes=', '')
    parts = byte_range.split('-')
    start = int(parts[0]) if parts[0] else 0
    end = int(parts[1]) if parts[1] else file_size - 1
    end = min(end, file_size - 1)
    length = end - start + 1

    def generate_chunk():
        with open(video_path, 'rb') as f:
            f.seek(start)
            remaining = length
            while remaining > 0:
                chunk = f.read(min(1024 * 512, remaining))
                if not chunk:
                    break
                remaining -= len(chunk)
                yield chunk

    return Response(generate_chunk(), status=206,
                    headers={
                        'Content-Type': mime_type,
                        'Content-Range': f'bytes {start}-{end}/{file_size}',
                        'Content-Length': str(length),
                        'Accept-Ranges': 'bytes',
                    })

# ─── SEED DATA ────────────────────────────────────────────────────────────────

def seed_movies():
    # ── Фильмы с реальными видеофайлами ─────────────────────────────────────
    real_movies = [
        {
            'title': 'Барби', 'title_en': 'Barbie',
            'year': 2023, 'duration': 114,
            'description': 'Барби живёт в идеальном мире Барбилэнде. Но после экзистенциального кризиса она отправляется в реальный мир, чтобы найти ответы на важные вопросы о смысле жизни.',
            'genre': 'Комедия, Фэнтези', 'country': 'США', 'director': 'Грета Гервиг',
            'actors': 'Марго Робби, Райан Гослинг, Америка Феррера',
            'rating_kp': 6.9, 'rating_imdb': 6.9, 'age_rating': '12+',
            'poster': 'https://upload.wikimedia.org/wikipedia/ru/4/4b/Barbie_2023_poster.jpeg?_=20230710033432',
            'trailer_url': 'https://www.youtube.com/watch?v=pBk4NYhWNMM',
            'video_file': 'barbie.mp4', 'is_premium': False,
        },
        {
            'title': 'Дюна: Часть вторая', 'title_en': 'Dune: Part Two',
            'year': 2024, 'duration': 166,
            'description': 'Пол Атрейдес объединяется с Чани и фрименами, вступая на путь мести против заговорщиков, уничтоживших его семью. Он стоит перед выбором между любовью и судьбой вселенной.',
            'genre': 'Фантастика, Боевик', 'country': 'США', 'director': 'Дени Вильнёв',
            'actors': 'Тимоти Шаламе, Зендая, Ребекка Фергюсон',
            'rating_kp': 8.2, 'rating_imdb': 8.5, 'age_rating': '16+',
            'poster': 'https://upload.wikimedia.org/wikipedia/ru/8/8e/Dune_Part_Two_poster.jpg',
            'trailer_url': 'https://www.youtube.com/watch?v=Way9Dexny3w',
            'video_file': 'dune2.mp4', 'is_premium': True,
        },
        {
            'title': 'Голодные игры: Баллада о певчих птицах и змеях', 'title_en': 'The Hunger Games: The Ballad of Songbirds & Snakes',
            'year': 2023, 'duration': 157,
            'description': 'История молодого Кориолана Сноу — будущего президента Панема. Честолюбивый студент становится наставником трибута из Двенадцатого дистрикта и постепенно превращается в тирана.',
            'genre': 'Фантастика, Боевик', 'country': 'США', 'director': 'Фрэнсис Лоуренс',
            'actors': 'Том Блит, Рэйчел Зеглер, Питер Динклэйдж',
            'rating_kp': 7.1, 'rating_imdb': 7.1, 'age_rating': '16+',
            'poster': 'https://upload.wikimedia.org/wikipedia/ru/7/79/The_Hunger_Games_The_Ballad_of_Songbirds_%26_Snakes.jpg',
            'trailer_url': 'https://www.youtube.com/watch?v=UGxmbMOTNKU',
            'video_file': 'hunger_games.mp4', 'is_premium': False,
        },
        {
            'title': 'Оппенгеймер', 'title_en': 'Oppenheimer',
            'year': 2023, 'duration': 180,
            'description': 'История жизни американского физика Роберта Оппенгеймера — создателя атомной бомбы. Гениальный учёный возглавляет секретный «Манхэттенский проект» и навсегда меняет мир.',
            'genre': 'Биография, Драма, История', 'country': 'США', 'director': 'Кристофер Нолан',
            'actors': 'Киллиан Мёрфи, Эмили Блант, Мэтт Дэймон, Роберт Дауни мл.',
            'rating_kp': 8.4, 'rating_imdb': 8.3, 'age_rating': '16+',
            'poster': 'https://upload.wikimedia.org/wikipedia/ru/4/4a/Oppenheimer_%28film%29.jpg',
            'trailer_url': 'https://www.youtube.com/watch?v=uYPbbksJxIg',
            'video_file': 'oppenheimer.mp4', 'is_premium': True,
        },
    ]

    for md in real_movies:
        # Добавляем только если ещё нет такого фильма (по video_file)
        if not Movie.query.filter_by(video_file=md['video_file']).first():
            db.session.add(Movie(**md))

    # ── Демо-фильмы без видео (если БД пустая) ───────────────────────────────
    if Movie.query.count() == len(real_movies):  # только что добавленные
        demo = [
            {'title': 'Побег из Шоушенка', 'title_en': 'The Shawshank Redemption', 'year': 1994,
             'description': 'Бухгалтер Энди Дюфрейн обвинён в убийстве собственной жены и её любовника. Оказавшись в тюрьме под названием Шоушенк, он сталкивается с жестокостью и беззаконием.',
             'genre': 'Драма', 'country': 'США', 'director': 'Фрэнк Дарабонт',
             'actors': 'Тим Роббинс, Морган Фриман', 'duration': 142,
             'rating_kp': 9.1, 'rating_imdb': 9.3, 'age_rating': '16+',
             'poster': 'https://image.openmoviedb.com/kinopoisk-images/1600647/e2c0a41e-9574-4cf0-9f19-2c7f1f0fed0e/orig',
             'is_premium': False},
            {'title': 'Интерстеллар', 'title_en': 'Interstellar', 'year': 2014,
             'description': 'Когда засуха, пыльные бури и вымирание растений приводят человечество к продовольственному кризису, коллектив исследователей и учёных отправляется сквозь червоточину.',
             'genre': 'Фантастика, Драма', 'country': 'США, Великобритания', 'director': 'Кристофер Нолан',
             'actors': 'Мэттью МакКонахи, Энн Хэтэуэй', 'duration': 169,
             'rating_kp': 8.6, 'rating_imdb': 8.7, 'age_rating': '12+',
             'poster': 'https://image.openmoviedb.com/kinopoisk-images/1600647/430042eb-ee00-4596-b435-4ee95cd94a88/orig',
             'is_premium': False},
            {'title': 'Начало', 'title_en': 'Inception', 'year': 2010,
             'description': 'Кобб — вор, обладающий редкой способностью проникать в чужие сны и похищать секреты, скрытые в подсознании.',
             'genre': 'Фантастика, Боевик', 'country': 'США', 'director': 'Кристофер Нолан',
             'actors': 'Леонардо ДиКаприо, Джозеф Гордон-Левитт', 'duration': 148,
             'rating_kp': 8.7, 'rating_imdb': 8.8, 'age_rating': '12+',
             'poster': 'https://image.openmoviedb.com/kinopoisk-images/1600647/a39fbde1-c0a7-4fd4-aff7-b6b23f5c0d89/orig',
             'is_premium': False},
            {'title': 'Матрица', 'title_en': 'The Matrix', 'year': 1999,
             'description': 'Хакер Нео узнаёт, что окружающий мир — лишь симуляция, созданная машинами для порабощения человечества.',
             'genre': 'Фантастика, Боевик', 'country': 'США', 'director': 'Вачовски',
             'actors': 'Киану Ривз, Лоренс Фишберн', 'duration': 136,
             'rating_kp': 8.5, 'rating_imdb': 8.7, 'age_rating': '16+',
             'poster': 'https://image.openmoviedb.com/kinopoisk-images/1600647/b3f26f15-6a47-4fbb-a989-97e6e0e5c3cb/orig',
             'is_premium': False},
        ]
        for md in demo:
            db.session.add(Movie(**md))

    db.session.commit()

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
        seed_movies()
    app.run(debug=True, port=5000)
