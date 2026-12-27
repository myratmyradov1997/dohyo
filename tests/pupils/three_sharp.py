while True:
    if distance() < 80:
        forward(100)
    elif distance_left() < 80:
        left(80)
    elif distance_right() < 80:
        right(80)
    else:
        right(70)
