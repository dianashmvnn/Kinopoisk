"""
Запустите этот скрипт ОДИН РАЗ, если у вас уже есть база данных cinemahub.db
и вы хотите добавить 4 фильма с реальными видеофайлами.

Использование:
  python add_movies.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))

from app import app, db, Movie

real_movies = [
    {
        'title': 'Барби', 'title_en': 'Barbie',
        'year': 2023, 'duration': 114,
        'description': 'Барби живёт в идеальном мире Барбилэнда. Но после экзистенциального кризиса она отправляется в реальный мир, чтобы найти ответы на важные вопросы о смысле жизни.',
        'genre': 'Комедия, Фэнтези', 'country': 'США', 'director': 'Грета Гервиг',
        'actors': 'Марго Робби, Райан Гослинг, Америка Феррера',
        'rating_kp': 6.9, 'rating_imdb': 6.9, 'age_rating': '12+',
        'poster': 'https://upload.wikimedia.org/wikipedia/ru/3/35/Barbie_film_poster.jpg',
        'trailer_url': 'https://www.youtube.com/watch?v=pBk4NYhWNMM',
        'video_file': 'barbie.mp4', 'is_premium': False,
    },
    {
        'title': 'Дюна: Часть вторая', 'title_en': 'Dune: Part Two',
        'year': 2024, 'duration': 166,
        'description': 'Пол Атрейдес объединяется с Чани и фрименами, вступая на путь мести против заговорщиков, уничтоживших его семью.',
        'genre': 'Фантастика, Боевик', 'country': 'США', 'director': 'Дени Вильнёв',
        'actors': 'Тимоти Шаламе, Зендая, Ребекка Фергюсон',
        'rating_kp': 8.2, 'rating_imdb': 8.5, 'age_rating': '16+',
        'poster': 'https://upload.wikimedia.org/wikipedia/ru/8/8e/Dune_Part_Two_poster.jpg',
        'trailer_url': 'https://www.youtube.com/watch?v=Way9Dexny3w',
        'video_file': 'dune2.mp4', 'is_premium': True,
    },
    {
        'title': 'Голодные игры: Баллада о певчих птицах и змеях',
        'title_en': 'The Hunger Games: The Ballad of Songbirds & Snakes',
        'year': 2023, 'duration': 157,
        'description': 'История молодого Кориолана Сноу — будущего президента Панема. Честолюбивый студент становится наставником трибута из Двенадцатого дистрикта.',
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
        'description': 'История жизни американского физика Роберта Оппенгеймера — создателя атомной бомбы. Гениальный учёный возглавляет секретный «Манхэттенский проект».',
        'genre': 'Биография, Драма, История', 'country': 'США', 'director': 'Кристофер Нолан',
        'actors': 'Киллиан Мёрфи, Эмили Блант, Мэтт Дэймон, Роберт Дауни мл.',
        'rating_kp': 8.4, 'rating_imdb': 8.3, 'age_rating': '16+',
        'poster': 'https://upload.wikimedia.org/wikipedia/ru/4/4a/Oppenheimer_%28film%29.jpg',
        'trailer_url': 'https://www.youtube.com/watch?v=uYPbbksJxIg',
        'video_file': 'oppenheimer.mp4', 'is_premium': True,
    },
]

with app.app_context():
    db.create_all()
    added = 0
    updated = 0
    for md in real_movies:
        existing = Movie.query.filter_by(video_file=md['video_file']).first()
        if existing:
            # Обновляем данные существующего фильма
            for k, v in md.items():
                setattr(existing, k, v)
            updated += 1
        else:
            db.session.add(Movie(**md))
            added += 1
    db.session.commit()
    print(f"✅ Готово! Добавлено: {added}, обновлено: {updated} фильмов.")
    print("\nФильмы в базе:")
    for m in Movie.query.order_by(Movie.id).all():
        status = "🎬 видео" if m.video_file else "— нет видео"
        print(f"  [{m.id}] {m.title} ({m.year}) {status}")
