/**
 * Summit 2 – ENT503 Listening Exercises: Units 6–10 (30 tracks, 6 per Unit)
 */

export const LISTENING_U06_U10 = [
  /* ===================== UNIT 6: TROUBLES WHILE TRAVELING ===================== */
  {
    id: "u06-l1",
    unitId: "u06",
    lessonTag: "Preview – Sự cố hành lý & chuyến bay",
    title: "Gate Check Surprise Before Boarding",
    context: "Thông báo và trao đổi ngắn tại cửa lên máy bay.",
    lines: [
      {
        speaker: "Agent",
        text: "Because today's flight is completely full, space in the overhead bin is running out quickly.",
        vi: "Vì chuyến bay hôm nay đã kín chỗ, không gian trong ngăn hành lý trên đầu đang hết rất nhanh.",
        blank: { answer: "overhead bin", hint: "ngăn hành lý trên đầu (2 từ)" },
      },
      {
        speaker: "Passenger",
        text: "Will I have to pay a checked baggage fee if I volunteer my rolling carry-on?",
        vi: "Tôi có phải đóng phí hành lý ký gửi nếu tự nguyện gửi vali xách tay kéo này không?",
        blank: { answer: "checked baggage fee", hint: "phí hành lý ký gửi (3 từ)" },
      },
      {
        speaker: "Agent",
        text: "Not at all—gate checking is free, just take out your laptop and essential medicine first.",
        vi: "Không hề ạ—ký gửi tại cửa hoàn toàn miễn phí, quý khách chỉ cần lấy máy tính xách tay và thuốc thiết yếu ra trước.",
      },
      {
        speaker: "Passenger",
        text: "Great, I already packed those in my small backpack so I can board a plane comfortably.",
        vi: "Tuyệt, tôi đã để sẵn mấy thứ đó trong ba lô nhỏ để lên máy bay thật gọn nhẹ.",
        blank: { answer: "board a plane", hint: "lên máy bay (3 từ)" },
      },
    ],
    mainIdea: {
      question: "Nhân viên cửa lên máy bay thông báo và hướng dẫn hành khách điều gì?",
      options: [
        "Hành khách phải trả thêm phí gấp đôi nếu mang vali kéo.",
        "Ngăn hành lý trên đầu sắp đầy, hành khách có thể ký gửi vali xách tay miễn phí tại cửa sau khi lấy laptop và thuốc ra.",
        "Chuyến bay bị hủy vì quá tải hành lý.",
        "Hành khách không được phép mang ba lô nhỏ lên khoang.",
      ],
      correctIndex: 1,
      explanation:
        "Chuyến bay kín chỗ nên ngăn trên đầu sắp hết; hành khách được ký gửi miễn phí tại cửa và chỉ cần giữ lại laptop cùng thuốc thiết yếu.",
    },
  },
  {
    id: "u06-l2",
    unitId: "u06",
    lessonTag: "Lesson 1 – Nguyên nhân sự cố đi lại",
    title: "Dealing With an Overbooked Flight",
    context: "Hội thoại tại quầy thủ tục sân bay vào dịp nghỉ lễ.",
    lines: [
      {
        speaker: "Traveler",
        text: "Excuse me, my boarding pass says 'seat assigned at gate.' Is the flight overbooked?",
        vi: "Xin lỗi, thẻ lên máy bay của tôi ghi 'sắp xếp ghế tại cửa'. Chuyến bay bị bán vượt chỗ à?",
        blank: { answer: "overbooked", hint: "bán vượt số chỗ (1 từ)" },
      },
      {
        speaker: "Clerk",
        text: "It is very tight today, and we also had a short weather delay on the incoming aircraft.",
        vi: "Hôm nay khá sát chỗ, và máy bay chiều đến cũng gặp một chút chậm trễ do thời tiết.",
        blank: { answer: "delay", hint: "sự chậm trễ (1 từ)" },
      },
      {
        speaker: "Traveler",
        text: "Good thing I arrived early and checked that my passport was still valid.",
        vi: "May mà tôi đến sớm và kiểm tra kỹ hộ chiếu vẫn còn hiệu lực.",
        blank: { answer: "valid", hint: "còn hiệu lực (1 từ)" },
      },
      {
        speaker: "Clerk",
        text: "Yes! Early check-in means your seat is secure—you will receive your row number in ten minutes.",
        vi: "Đúng vậy ạ! Làm thủ tục sớm giúp ghế của anh được giữ chắc—anh sẽ nhận số hàng ghế trong mười phút nữa.",
      },
    ],
    mainIdea: {
      question: "Vì sao hành khách vẫn giữ chắc được chỗ dù chuyến bay rất đông?",
      options: [
        "Vì anh ấy mua vé hạng thương gia đắt nhất.",
        "Vì anh ấy đến sớm và làm thủ tục kịp thời cùng giấy tờ hợp lệ.",
        "Vì nhiều hành khách khác đã hủy chuyến do thời tiết.",
        "Vì hãng bay đổi sang máy bay lớn hơn.",
      ],
      correctIndex: 1,
      explanation:
        "Nhân viên xác nhận nhờ check-in sớm và giấy tờ đầy đủ, chỗ ngồi của hành khách vẫn được đảm bảo.",
    },
  },
  {
    id: "u06-l3",
    unitId: "u06",
    lessonTag: "Lesson 2 – Nhờ giúp đỡ và cảm ơn",
    title: "Asking a Kind Favor at the Station",
    context: "Cuộc trò chuyện lịch sự giữa hai hành khách tại ga tàu đông đúc.",
    lines: [
      {
        speaker: "Linh",
        text: "Excuse me, I wonder if you could do me a favor while I grab water for my mom?",
        vi: "Xin lỗi, tôi tự hỏi bạn có thể giúp tôi một việc trong lúc tôi đi lấy nước cho mẹ không?",
        blank: { answer: "do me a favor", hint: "giúp tôi một việc (4 từ)" },
      },
      {
        speaker: "David",
        text: "Sure, how can I help?",
        vi: "Được chứ, tôi giúp gì được nào?",
      },
      {
        speaker: "Linh",
        text: "Could you keep my place in line for two minutes? The ticket counter is moving slowly.",
        vi: "Bạn giữ chỗ trong hàng giúp mình hai phút được không? Quầy vé đang di chuyển chậm quá.",
        blank: { answer: "keep my place in line", hint: "giữ chỗ trong hàng giúp tôi (5 từ)" },
      },
      {
        speaker: "David",
        text: "I would be happy to—just take your time and hurry back safely.",
        vi: "Tôi rất sẵn lòng—bạn cứ đi thong thả rồi quay lại an toàn nhé.",
        blank: { answer: "happy to", hint: "rất sẵn lòng (2 từ)" },
      },
    ],
    mainIdea: {
      question: "Linh nhờ David giúp việc gì ở nhà ga?",
      options: [
        "Trông giúp chiếc vali lớn trong một giờ.",
        "Giữ chỗ giúp trong hàng mua vé hai phút để cô đi lấy nước cho mẹ.",
        "Mua hộ hai vé tàu đến thành phố khác.",
        "Chỉ đường đến quầy đổi tiền gần nhất.",
      ],
      correctIndex: 1,
      explanation:
        "Linh lịch sự nhờ David giữ chỗ trong hàng hai phút để chạy đi lấy nước cho mẹ và David vui vẻ nhận lời.",
    },
  },
  {
    id: "u06-l4",
    unitId: "u06",
    lessonTag: "Lesson 3 – An toàn Internet khi du lịch",
    title: "Safe Banking While Traveling",
    context: "Lời nhắc an ninh mạng ngắn dành cho sinh viên chuẩn bị đi trao đổi nước ngoài.",
    lines: [
      {
        speaker: "Narrator",
        text: "When landing in a new city, connecting to airport public Wi-Fi is fine for reading maps.",
        vi: "Khi vừa hạ cánh ở thành phố mới, dùng Wi-Fi công cộng sân bay để xem bản đồ thì ổn.",
        blank: { answer: "public Wi-Fi", hint: "Wi-Fi công cộng (2 từ)" },
      },
      {
        speaker: "Narrator",
        text: "Never type bank passwords on an open wireless hotspot where a hacker could capture traffic.",
        vi: "Đừng bao giờ nhập mật khẩu ngân hàng trên điểm phát sóng mở nơi tin tặc có thể chặn dữ liệu.",
        blank: { answer: "wireless hotspot", hint: "điểm phát sóng Wi-Fi (2 từ)" },
      },
      {
        speaker: "Narrator",
        text: "Turn on instant fraud alerts on your card app and always remember to log out of hostel computers.",
        vi: "Hãy bật cảnh báo gian lận tức thì trên ứng dụng thẻ và luôn nhớ đăng xuất khỏi máy tính nhà nghỉ.",
        blank: { answer: "log out", hint: "đăng xuất (2 từ)" },
      },
      {
        speaker: "Narrator",
        text: "Two simple precautions keep your trip smooth and free of identity theft.",
        vi: "Hai bước phòng ngừa đơn giản giữ chuyến đi suôn sẻ và tránh bị đánh cắp danh tính.",
      },
    ],
    mainIdea: {
      question: "Mục đích chính của đoạn hướng dẫn này là gì?",
      options: [
        "Cấm du khách sử dụng điện thoại tại sân bay quốc tế.",
        "Nhắc những thói quen bảo mật cơ bản để tránh mất tài khoản và danh tính khi dùng mạng công cộng lúc đi xa.",
        "So sánh giá các gói cước SIM du lịch giữa các quốc gia.",
        "Hướng dẫn cách mở tài khoản ngân hàng mới ở nước ngoài.",
      ],
      correctIndex: 1,
      explanation:
        "Đoạn nghe cảnh báo không nhập mật khẩu ngân hàng trên điểm phát sóng mở, khuyên bật cảnh báo gian lận và luôn đăng xuất máy tính chung.",
    },
  },
  {
    id: "u06-l5",
    unitId: "u06",
    lessonTag: "Lesson 4 – Khai báo đồ bị mất hoặc hỏng",
    title: "Reporting a Lost Passport Calmly",
    context: "Hội thoại tại bàn hỗ trợ sau khi du khách phát hiện mất hộ chiếu.",
    lines: [
      {
        speaker: "Tourist",
        text: "Hello, I need to file a report—my bag was unzipped on the bus and I now have a lost passport.",
        vi: "Xin chào, tôi cần trình báo—túi tôi bị mở khóa trên xe buýt và giờ tôi bị mất hộ chiếu.",
        blank: { answer: "lost passport", hint: "hộ chiếu bị mất (2 từ)" },
      },
      {
        speaker: "Officer",
        text: "Stay calm, we will help you right away. Was your wallet or purse stolen too?",
        vi: "Anh cứ bình tĩnh, chúng tôi sẽ hỗ trợ ngay. Ví hay túi xách tay của anh có bị đánh cắp không?",
        blank: { answer: "stolen", hint: "bị đánh cắp (1 từ)" },
      },
      {
        speaker: "Tourist",
        text: "Luckily no—my cards are safe, and my phone is only slightly scratched, not broken.",
        vi: "May là không—thẻ của tôi vẫn an toàn, còn điện thoại chỉ hơi xước nhẹ chứ không bị vỡ.",
        blank: { answer: "broken", hint: "bị vỡ, hỏng (1 từ)" },
      },
      {
        speaker: "Officer",
        text: "Good. Bring this signed police slip plus a photo copy of your ID to your embassy tomorrow morning.",
        vi: "Tốt rồi. Anh mang biên bản cảnh sát có chữ ký này cùng bản ảnh giấy tờ tùy thân đến đại sứ quán vào sáng mai nhé.",
      },
    ],
    mainIdea: {
      question: "Du khách cần làm gì tiếp theo sau khi nhận biên bản từ cảnh sát?",
      options: [
        "Quay lại trạm xe buýt chờ tài xế trả lại túi.",
        "Mang biên bản đã ký cùng bản sao ảnh giấy tờ đến đại sứ quán vào sáng hôm sau.",
        "Khóa toàn bộ thẻ ngân hàng vì ví đã bị lấy cắp.",
        "Mua điện thoại mới ngay lập tức vì máy đã hỏng hoàn toàn.",
      ],
      correctIndex: 1,
      explanation:
        "Thẻ và điện thoại vẫn ổn; cảnh sát hướng dẫn mang biên bản có chữ ký và bản ảnh giấy tờ tới đại sứ quán vào sáng mai.",
    },
  },
  {
    id: "u06-l6",
    unitId: "u06",
    lessonTag: "Review – Ôn tập cuối Unit 6",
    title: "Recovering From a Missed Connection",
    context: "Hội thoại điện thoại giữa một du khách ở sân bay trung chuyển và bạn đón ở nhà.",
    lines: [
      {
        speaker: "An",
        text: "Hey, sorry for the late update—a storm caused a missed connection in Singapore.",
        vi: "Này, xin lỗi báo muộn—cơn bão làm mình bị lỡ chuyến nối tiếp ở Singapore rồi.",
        blank: { answer: "missed connection", hint: "lỡ chuyến nối tiếp (2 từ)" },
      },
      {
        speaker: "Minh",
        text: "Oh no! What a travel hassle. Did the airline put you on the next flight?",
        vi: "Ôi không! Phiền toái đi lại thật đấy. Hãng bay đã xếp cậu lên chuyến tiếp theo chưa?",
        blank: { answer: "travel hassle", hint: "sự phiền toái khi đi lại (2 từ)" },
      },
      {
        speaker: "An",
        text: "Yes, I checked the app first and asked politely, so they gave me a seat departing in three hours plus a meal voucher.",
        vi: "Rồi, mình tra ứng dụng trước rồi hỏi lịch sự, nên họ xếp mình chuyến bay sau ba tiếng kèm phiếu ăn.",
      },
      {
        speaker: "Minh",
        text: "Awesome—text me when you take off and I will meet you at arrivals. Better safe than sorry with this storm!",
        vi: "Tuyệt—nhắn mình lúc cất cánh nhé, mình ra sảnh đến đón. Gặp bão thế này cẩn tắc vô áy náy vẫn hơn!",
        blank: { answer: "Better safe than sorry", hint: "cẩn tắc vô áy náy (4 từ)" },
      },
    ],
    mainIdea: {
      question: "Tình hình chuyến đi hiện tại của An như thế nào?",
      options: [
        "An phải ngủ lại sân bay Singapore suốt hai ngày.",
        "An lỡ chuyến do bão nhưng đã được hãng xếp lên chuyến sau 3 tiếng kèm phiếu ăn.",
        "An quyết định hủy toàn bộ chuyến đi và quay lại điểm xuất phát.",
        "Minh không thể ra sân bay đón An nữa.",
      ],
      correctIndex: 1,
      explanation:
        "An đã được đổi sang chuyến bay sau ba tiếng cùng phiếu ăn và sẽ nhắn Minh khi cất cánh.",
    },
  },

  /* ===================== UNIT 7: MIND OVER MATTER ===================== */
  {
    id: "u07-l1",
    unitId: "u07",
    lessonTag: "Preview – Ảo ảnh & diễn giải thị giác",
    title: "Comparing Two Optical Tricks",
    context: "Hai sinh viên mỹ thuật trao đổi bên một bức tranh ảo ảnh thị giác ở triển lãm.",
    lines: [
      {
        speaker: "Thu",
        text: "Wait—I may be imagining things, or are those gray dots actually flashing between the squares?",
        vi: "Khoan—có thể mình đang tưởng tượng, hay mấy chấm xám giữa các ô vuông đang nhấp nháy thật vậy?",
        blank: { answer: "imagining things", hint: "đang tưởng tượng (2 từ)" },
      },
      {
        speaker: "Ben",
        text: "Nothing is moving at all! It is a famous optical illusion caused by high contrast.",
        vi: "Không có gì chuyển động cả! Đó là một ảo ảnh thị giác nổi tiếng do độ tương phản cao gây ra.",
        blank: { answer: "illusion", hint: "ảo ảnh (1 từ)" },
      },
      {
        speaker: "Thu",
        text: "Even the vertical line looks longer than the horizontal one, though the label says both are ten centimeters.",
        vi: "Ngay cả đường thẳng đứng cũng trông dài hơn đường nằm ngang, dù bảng chú thích ghi cả hai đều dài mười phân.",
        blank: { answer: "horizontal", hint: "nằm ngang (1 từ)" },
      },
      {
        speaker: "Ben",
        text: "It really shows how quickly our brains interpret shapes instead of measuring them strictly.",
        vi: "Nó thật sự cho thấy não ta diễn giải hình khối nhanh đến mức nào thay vì đo đạc chính xác.",
      },
    ],
    mainIdea: {
      question: "Hai sinh viên đang quan sát và thảo luận điều gì tại triển lãm?",
      options: [
        "Một màn hình điện tử bị hỏng đèn nhấp nháy.",
        "Cách ảo ảnh thị giác đánh lừa não bộ khi diễn giải độ tương phản và chiều dài đường thẳng.",
        "Cách dùng thước đo khung tranh trong bảo tàng.",
        "Sự khác biệt giữa hội họa cổ điển và nhiếp ảnh.",
      ],
      correctIndex: 1,
      explanation:
        "Thu và Ben quan sát bức tranh ảo ảnh và nhận ra não bộ diễn giải hình khối theo tương phản thay vì đo chính xác.",
    },
  },
  {
    id: "u07-l2",
    unitId: "u07",
    lessonTag: "Lesson 1 – Hoài nghi trước lời quảng cáo quá đà",
    title: "Questioning a Miracle Study Pill",
    context: "Hai bạn cùng lớp nói về một quảng cáo thuốc 'nhớ siêu tốc' trên mạng.",
    lines: [
      {
        speaker: "Dat",
        text: "Look at this ad—it claims one herbal capsule lets you memorize a hundred pages overnight!",
        vi: "Nhìn quảng cáo này đi—nó bảo một viên thảo dược giúp thuộc trăm trang sách sau một đêm!",
      },
      {
        speaker: "Hien",
        text: "Oh, come on. You do not buy that, do you?",
        vi: "Thôi đi mà. Cậu không tin chuyện đó chứ?",
        blank: { answer: "buy that", hint: "tin chuyện đó (2 từ)" },
      },
      {
        speaker: "Dat",
        text: "Well, it has five hundred five-star reviews under the post.",
        vi: "Ừ thì dưới bài đăng có tận năm trăm đánh giá năm sao đấy.",
      },
      {
        speaker: "Hien",
        text: "That is just too good to be true. Most miracle ads pay for fake reviews—sleep and flashcards still win.",
        vi: "Chuyện đó tốt đẹp đến mức khó tin. Hầu hết quảng cáo thần kỳ đều mua đánh giá ảo—ngủ đủ giấc và thẻ ghi nhớ vẫn thắng thôi.",
        blank: { answer: "too good to be true", hint: "tốt đến mức khó tin (5 từ)" },
      },
    ],
    mainIdea: {
      question: "Thái độ của Hiền trước quảng cáo viên uống nhớ siêu tốc là gì?",
      options: [
        "Hiền muốn đặt mua chung với Đạt để ôn thi nhanh hơn.",
        "Hiền hoài nghi vì lời hứa quá phi thực tế và khuyên quay về giấc ngủ tốt cùng thẻ học.",
        "Hiền tin các đánh giá 5 sao trên mạng luôn hoàn toàn đáng tin.",
        "Hiền khuyên Đạt thức trắng đêm học thay vì uống thuốc.",
      ],
      correctIndex: 1,
      explanation:
        "Hiền phản biện rằng lời hứa 'tốt đến khó tin' và đánh giá có thể là ảo, khẳng định ngủ đủ và ôn tập thực chất vẫn hiệu quả nhất.",
    },
  },
  {
    id: "u07-l3",
    unitId: "u07",
    lessonTag: "Lesson 2 – Niềm tin may mắn & thói quen",
    title: "The Lucky Pen Before Finals",
    context: "Hội thoại nhẹ nhàng giữa hai sinh viên trước cổng phòng thi.",
    lines: [
      {
        speaker: "Ngan",
        text: "Are you really bringing that old blue pen again? Is it your lucky charm?",
        vi: "Cậu lại mang cây bút xanh cũ đó thật hả? Nó là bùa may mắn của cậu à?",
        blank: { answer: "lucky charm", hint: "vật mang lại may mắn (2 từ)" },
      },
      {
        speaker: "Khanh",
        text: "Haha, I know I am not doomed if I forget it, so I packed two backups just in case.",
        vi: "Haha, mình biết mình đâu có chắc chắn trượt nếu quên nó, nên mình mang thêm hai cây dự phòng cho chắc.",
        blank: { answer: "doomed", hint: "chắc chắn gặp kết cục xấu (1 từ)" },
      },
      {
        speaker: "Ngan",
        text: "So why keep carrying the scratched one?",
        vi: "Thế sao cậu vẫn giữ cây bị trầy xước đó?",
      },
      {
        speaker: "Khanh",
        text: "It is just a familiar ritual—holding it reminds me I prepared well and helps me settle down.",
        vi: "Chỉ là một thói quen quen thuộc thôi—cầm nó nhắc mình nhớ là mình đã ôn kỹ và giúp mình bình tâm lại.",
        blank: { answer: "ritual", hint: "thói quen/nghi thức quen thuộc (1 từ)" },
      },
    ],
    mainIdea: {
      question: "Vì sao Khánh vẫn mang cây bút xanh cũ vào phòng thi?",
      options: [
        "Vì Khánh tin mình chắc chắn sẽ thi trượt nếu thiếu nó.",
        "Vì nó là thói quen quen thuộc tạo cảm giác yên tâm, dù Khánh vẫn chuẩn bị bút dự phòng đầy đủ.",
        "Vì đó là cây bút duy nhất Khánh có ở ký túc xá.",
        "Vì phòng thi bắt buộc phải dùng loại bút đó.",
      ],
      correctIndex: 1,
      explanation:
        "Khánh hoàn toàn tỉnh táo mang theo bút dự phòng, còn cây bút cũ chỉ đóng vai trò nghi thức quen thuộc giúp bình tĩnh hơn.",
    },
  },
  {
    id: "u07-l4",
    unitId: "u07",
    lessonTag: "Lesson 3 – Hiệu ứng giả dược & ám thị",
    title: "Expectation in Clinical Trials",
    context: "Đoạn giảng ngắn của sinh viên y khoa về cách thiết kế thử nghiệm thuốc.",
    lines: [
      {
        speaker: "Narrator",
        text: "To test whether a new headache pill truly works, doctors give half the volunteers an inactive placebo.",
        vi: "Để kiểm tra viên thuốc đau đầu mới có thật sự hiệu quả không, bác sĩ cho một nửa tình nguyện viên uống giả dược không hoạt chất.",
        blank: { answer: "placebo", hint: "giả dược (1 từ)" },
      },
      {
        speaker: "Narrator",
        text: "Even without any active ingredient, many people in the control group feel genuine relief.",
        vi: "Ngay cả khi không có hoạt chất nào, nhiều người trong nhóm đối chứng vẫn thấy đỡ đau thật sự.",
        blank: { answer: "active ingredient", hint: "hoạt chất (2 từ)" },
      },
      {
        speaker: "Narrator",
        text: "Conversely, the nocebo effect explains why expecting nausea can make volunteers feel dizzy after a sugar pill.",
        vi: "Ngược lại, hiệu ứng nocebo giải thích vì sao việc lo bị buồn nôn có thể khiến tình nguyện viên chóng mặt sau khi uống viên đường.",
        blank: { answer: "nocebo effect", hint: "hiệu ứng nocebo (2 từ)" },
      },
      {
        speaker: "Narrator",
        text: "Comparing both groups fairly lets scientists separate real chemical power from human expectation.",
        vi: "So sánh công bằng hai nhóm giúp nhà khoa học tách biệt tác dụng hóa học thật khỏi kỳ vọng của con người.",
      },
    ],
    mainIdea: {
      question: "Vì sao thử nghiệm lâm sàng cần nhóm dùng giả dược (placebo)?",
      options: [
        "Để giảm chi phí sản xuất thuốc cho bệnh viện.",
        "Để tách biệt tác dụng thực của hoạt chất với ảnh hưởng tâm lý từ kỳ vọng của người dùng.",
        "Vì giả dược luôn chữa đau đầu tốt hơn thuốc thật.",
        "Để ngăn tình nguyện viên cảm thấy bất kỳ tác dụng phụ nào.",
      ],
      correctIndex: 1,
      explanation:
        "So sánh giữa nhóm thuốc thật và nhóm giả dược giúp nhà khoa học đo chính xác hiệu quả hóa học thật tách khỏi kỳ vọng tâm lý.",
    },
  },
  {
    id: "u07-l5",
    unitId: "u07",
    lessonTag: "Lesson 4 – Vượt qua nỗi ám ảnh",
    title: "Overcoming a Elevator Phobia",
    context: "Cuộc trò chuyện giữa hai người bạn về hành trình vượt qua chứng sợ không gian kín.",
    lines: [
      {
        speaker: "Hao",
        text: "Wait—you took the elevator up to the tenth floor today! Did your phobia just disappear?",
        vi: "Khoan—hôm nay cậu đi thang máy lên tận tầng mười luôn á! Chứng ám ảnh của cậu tự biến mất rồi sao?",
        blank: { answer: "phobia", hint: "chứng ám ảnh sợ hãi (1 từ)" },
      },
      {
        speaker: "My",
        text: "Not overnight! For years people told me to put it out of my mind, which never worked.",
        vi: "Không phải sau một đêm đâu! Bao năm người ta cứ bảo mình gạt nó khỏi đầu đi, mà chẳng bao giờ hiệu quả.",
        blank: { answer: "out of my mind", hint: "ra khỏi đầu tôi (4 từ)" },
      },
      {
        speaker: "Hao",
        text: "So what helped you finally change your mind about getting inside?",
        vi: "Vậy điều gì cuối cùng giúp cậu thay đổi cảm giác khi bước vào thang máy?",
        blank: { answer: "change your mind", hint: "thay đổi suy nghĩ / đổi ý (3 từ)" },
      },
      {
        speaker: "My",
        text: "I practiced riding just one floor with a friend for two weeks until my heart stayed steady.",
        vi: "Mình tập đi đúng một tầng cùng một người bạn suốt hai tuần đến khi nhịp tim hoàn toàn ổn định.",
      },
    ],
    mainIdea: {
      question: "My đã vượt qua nỗi sợ thang máy bằng cách nào?",
      options: [
        "Tự nhủ quên đi nỗi sợ chỉ trong một buổi sáng.",
        "Luyện tập đi từng bước nhỏ một tầng cùng bạn trong hai tuần để quen dần.",
        "Đi thẳng lên tầng cao nhất một mình ngay lần đầu.",
        "Chuyển sang làm việc ở tòa nhà chỉ có một tầng.",
      ],
      correctIndex: 1,
      explanation:
        "Thay vì cố ép quên, My tập đi từng tầng một cùng bạn trong hai tuần cho tới khi cơ thể bình tĩnh hẳn.",
    },
  },
  {
    id: "u07-l6",
    unitId: "u07",
    lessonTag: "Review – Ôn tập cuối Unit 7",
    title: "Making Up Your Mind Under Pressure",
    context: "Đoạn hướng dẫn ngắn về cách ra quyết định sáng suốt khi có quá nhiều lựa chọn.",
    lines: [
      {
        speaker: "Narrator",
        text: "When students face five club invitations at once, it is surprisingly hard to make up their mind.",
        vi: "Khi sinh viên nhận năm lời mời câu lạc bộ cùng lúc, việc đưa ra quyết định lại khó đến bất ngờ.",
        blank: { answer: "make up their mind", hint: "quyết định (4 từ)" },
      },
      {
        speaker: "Narrator",
        text: "Overthinking every small detail makes our stress feel giant, even when most worries are all in our mind.",
        vi: "Nghĩ quá nhiều từng chi tiết nhỏ khiến căng thẳng trông khổng lồ, dù phần lớn nỗi lo chỉ nằm trong tưởng tượng.",
        blank: { answer: "all in our mind", hint: "chỉ tồn tại trong trí tưởng tượng (4 từ)" },
      },
      {
        speaker: "Narrator",
        text: "Narrowing options down to two priorities gives you a good chance of enjoying the commitment you choose.",
        vi: "Thu hẹp lựa chọn còn hai ưu tiên giúp bạn có nhiều khả năng tận hưởng hoạt động mình chọn.",
        blank: { answer: "good chance", hint: "nhiều khả năng (2 từ)" },
      },
      {
        speaker: "Narrator",
        text: "A clear, calm choice beats endless hesitation every time.",
        vi: "Một lựa chọn rõ ràng, bình tĩnh lúc nào cũng tốt hơn sự do dự kéo dài.",
      },
    ],
    mainIdea: {
      question: "Giải pháp được gợi ý khi cảm thấy quá tải trước nhiều lựa chọn là gì?",
      options: [
        "Tham gia đồng thời cả năm câu lạc bộ để khỏi bỏ lỡ.",
        "Thu hẹp còn hai ưu tiên chính và đưa ra quyết định dứt khoát thay vì do dự mãi.",
        "Từ chối tất cả các câu lạc bộ trong suốt năm học.",
        "Nhờ người lạ chọn ngẫu nhiên giúp mình.",
      ],
      correctIndex: 1,
      explanation:
        "Thu gọn xuống hai ưu tiên giúp giảm lo âu tự tưởng tượng và tận hưởng lựa chọn của mình hơn.",
    },
  },

  /* ===================== UNIT 8: PERFORMING AT YOUR BEST ===================== */
  {
    id: "u08-l1",
    unitId: "u08",
    lessonTag: "Preview – Trí tuệ cảm xúc",
    title: "Handling Tough Feedback With EQ",
    context: "Hai thành viên dự án trao đổi sau buổi duyệt thiết kế khá căng thẳng.",
    lines: [
      {
        speaker: "Vy",
        text: "That client critique came completely out of the blue! How did you stay so calm?",
        vi: "Lời phê bình của khách hàng đến hoàn toàn bất ngờ! Sao cậu vẫn bình tĩnh được thế?",
        blank: { answer: "out of the blue", hint: "đột nhiên, bất ngờ (4 từ)" },
      },
      {
        speaker: "Khoa",
        text: "I took one slow breath and reminded myself that emotional intelligence matters most when plans wobble.",
        vi: "Mình hít thở chậm một nhịp và tự nhắc rằng trí tuệ cảm xúc quan trọng nhất chính lúc kế hoạch lung lay.",
        blank: { answer: "emotional intelligence", hint: "trí tuệ cảm xúc (2 từ)" },
      },
      {
        speaker: "Vy",
        text: "And by asking clarifying questions, you turned a tense debate into three clear revisions.",
        vi: "Và nhờ đặt câu hỏi làm rõ, cậu biến cuộc tranh luận căng thẳng thành ba điểm chỉnh sửa rõ ràng.",
      },
      {
        speaker: "Khoa",
        text: "Now let us put our nose to the grindstone for two hours and send an updated mockup tonight.",
        vi: "Giờ mình tập trung làm việc chăm chỉ trong hai tiếng và gửi bản mẫu cập nhật tối nay nhé.",
        blank: { answer: "nose to the grindstone", hint: "tập trung làm việc cật lực (4 từ)" },
      },
    ],
    mainIdea: {
      question: "Khoa đã xử lý lời phê bình bất ngờ từ khách hàng như thế nào?",
      options: [
        "Tranh cãi lại để bảo vệ thiết kế ban đầu.",
        "Giữ bình tĩnh, đặt câu hỏi làm rõ và chuyển thành các đầu mục sửa cụ thể.",
        "Rời khỏi phòng họp sớm để tránh căng thẳng.",
        "Đề nghị hoãn dự án sang tháng sau.",
      ],
      correctIndex: 1,
      explanation:
        "Khoa vận dụng trí tuệ cảm xúc, giữ bình tĩnh và hỏi làm rõ để nhanh chóng chốt phương án chỉnh sửa.",
    },
  },
  {
    id: "u08-l2",
    unitId: "u08",
    lessonTag: "Lesson 1 – Tài năng và điểm mạnh",
    title: "Building a Balanced Startup Team",
    context: "Hai sinh viên lập đội thi khởi nghiệp phân chia vai trò theo năng lực.",
    lines: [
      {
        speaker: "Tuan",
        text: "We definitely need Minh on our team—she has a sharp head for figures and loves building budgets.",
        vi: "Tụi mình chắc chắn cần Minh trong đội—cậu ấy rất giỏi tính toán con số và thích lập ngân sách.",
        blank: { answer: "head for figures", hint: "giỏi tính toán con số (3 từ)" },
      },
      {
        speaker: "Nga",
        text: "Agreed. And since you are mechanically inclined, you can lead the hardware demo.",
        vi: "Đồng ý. Và vì cậu có khiếu máy móc, cậu có thể phụ trách phần trình diễn phần cứng.",
        blank: { answer: "mechanically inclined", hint: "có khiếu máy móc (2 từ)" },
      },
      {
        speaker: "Tuan",
        text: "What about the pitch deck and user interviews?",
        vi: "Còn bộ slide thuyết trình và phỏng vấn người dùng thì sao?",
      },
      {
        speaker: "Nga",
        text: "Leave that to me—I have an eye for detail and enjoy testing prototypes with real customers.",
        vi: "Để mình lo—mình khá tinh mắt về chi tiết và thích thử nghiệm mẫu với khách hàng thật.",
        blank: { answer: "eye for detail", hint: "tinh mắt, giỏi bắt chi tiết nhỏ (3 từ)" },
      },
    ],
    mainIdea: {
      question: "Đội thi khởi nghiệp đang phân công công việc dựa trên nguyên tắc nào?",
      options: [
        "Bốc thăm ngẫu nhiên để mọi người đều làm việc mình chưa quen.",
        "Phân vai dựa theo thế mạnh riêng của từng thành viên: tài chính, kỹ thuật và thiết kế/khách hàng.",
        "Giao hết toàn bộ phần khó nhất cho một người.",
        "Chỉ tuyển những bạn giỏi toán tài chính.",
      ],
      correctIndex: 1,
      explanation:
        "Ba thành viên phân rõ thế mạnh bổ trợ: Minh lo số liệu/ngân sách, Tuấn lo phần cứng và Nga lo chi tiết slide cùng khách hàng.",
    },
  },
  {
    id: "u08-l3",
    unitId: "u08",
    lessonTag: "Lesson 2 – Phát triển nhiều trí thông minh",
    title: "Expanding Beyond Your Comfort Zone",
    context: "Đoạn chia sẻ podcast học tập về rèn luyện đa trí tuệ.",
    lines: [
      {
        speaker: "Host",
        text: "Many engineering students excel at mathematical intelligence yet feel shy about public storytelling.",
        vi: "Nhiều sinh viên kỹ thuật xuất sắc về trí thông minh toán học nhưng lại ngại kể chuyện trước đám đông.",
        blank: { answer: "mathematical intelligence", hint: "trí thông minh toán học (2 từ)" },
      },
      {
        speaker: "Host",
        text: "Joining a book club or writing short summaries weekly steadily grows linguistic intelligence.",
        vi: "Tham gia câu lạc bộ sách hoặc viết tóm tắt ngắn mỗi tuần giúp phát triển đều đặn trí thông minh ngôn ngữ.",
        blank: { answer: "linguistic intelligence", hint: "trí thông minh ngôn ngữ (2 từ)" },
      },
      {
        speaker: "Host",
        text: "Similarly, volunteering as a peer mentor sharpens interpersonal intelligence through everyday listening.",
        vi: "Tương tự, tình nguyện làm người hướng dẫn bạn học mài sắc trí thông minh giao tiếp qua việc lắng nghe hằng ngày.",
        blank: { answer: "interpersonal intelligence", hint: "trí thông minh giao tiếp (2 từ)" },
      },
      {
        speaker: "Host",
        text: "Stretching one unfamiliar skill each semester makes you far more adaptable.",
        vi: "Rèn thêm một kỹ năng mới mỗi học kỳ sẽ giúp bạn linh hoạt hơn rất nhiều.",
      },
    ],
    mainIdea: {
      question: "Người dẫn podcast khuyên sinh viên nên phát triển bản thân theo hướng nào?",
      options: [
        "Chỉ tập trung duy nhất vào thế mạnh sẵn có để đạt điểm cao.",
        "Chủ động rèn mở rộng thêm các kỹ năng ngôn ngữ và giao tiếp ngoài vùng quen thuộc mỗi học kỳ.",
        "Chuyển hết từ ngành kỹ thuật sang ngành văn học.",
        "Tránh tham gia hoạt động câu lạc bộ vì tốn thời gian.",
      ],
      correctIndex: 1,
      explanation:
        "Podcast khuyến khích sinh viên mở rộng các loại trí thông minh ít dùng như ngôn ngữ và giao tiếp để linh hoạt hơn.",
    },
  },
  {
    id: "u08-l4",
    unitId: "u08",
    lessonTag: "Lesson 3 – Tập trung làm việc hiệu quả",
    title: "Designing a Distraction-Free Study Block",
    context: "Hội thoại giữa hai bạn sinh viên về cách ôn bài không bị điện thoại làm phiền.",
    lines: [
      {
        speaker: "Lan",
        text: "How did you finish reading all three chapters before lunch today?",
        vi: "Sao hôm nay cậu đọc xong cả ba chương trước bữa trưa thế?",
      },
      {
        speaker: "Hai",
        text: "Easy—I make a list of three clear pages at night, then go offline from eight to ten in the morning.",
        vi: "Đơn giản lắm—tối mình lập danh sách ba phần rõ ràng, rồi sáng từ tám đến mười giờ mình ngắt mạng.",
        blank: { answer: "go offline", hint: "ngắt kết nối mạng (2 từ)" },
      },
      {
        speaker: "Lan",
        text: "Do you not worry about missing group chat messages?",
        vi: "Cậu không lo bỏ lỡ tin nhắn nhóm à?",
      },
      {
        speaker: "Hai",
        text: "Nothing is urgent for two hours. Once you develop a routine and reserve 'do not disturb' time, studying feels half as tiring.",
        vi: "Hai tiếng thì chẳng có gì quá gấp đâu. Một khi tạo thói quen và dành giờ không bị làm phiền, việc học đỡ mệt đi một nửa.",
        blank: { answer: "develop a routine", hint: "tạo thói quen (3 từ)" },
      },
    ],
    mainIdea: {
      question: "Phương pháp giúp Hải hoàn thành bài đọc nhanh vào buổi sáng là gì?",
      options: [
        "Đọc lướt qua thật nhanh mà không ghi chú.",
        "Lập danh sách mục tiêu từ tối hôm trước và duy trì khung giờ sáng ngắt mạng không bị làm phiền.",
        "Trả lời hết tin nhắn nhóm cứ mỗi năm phút một lần.",
        "Thức dậy từ bốn giờ sáng mỗi ngày.",
      ],
      correctIndex: 1,
      explanation:
        "Hải lập danh sách từ tối hôm trước và giữ khung giờ 8–10h sáng ngắt mạng theo thói quen ổn định.",
    },
  },
  {
    id: "u08-l5",
    unitId: "u08",
    lessonTag: "Lesson 4 – Phẩm chất của người sáng tạo",
    title: "What Makes a Designer Inventive",
    context: "Đoạn nhận xét ngắn của giảng viên thiết kế về cách rèn óc sáng tạo.",
    lines: [
      {
        speaker: "Lecturer",
        text: "Students often assume the most inventive designers simply sit in a quiet room waiting for magic ideas.",
        vi: "Sinh viên thường nghĩ những nhà thiết kế giàu óc sáng chế nhất chỉ ngồi phòng yên tĩnh chờ ý tưởng kỳ diệu.",
        blank: { answer: "inventive", hint: "giỏi nghĩ giải pháp/đồ vật mới (1 từ)" },
      },
      {
        speaker: "Lecturer",
        text: "In practice, they are remarkably observant—watching how commuters carry umbrellas or how elderly shoppers read labels.",
        vi: "Thực tế họ cực kỳ tinh ý—quan sát người đi làm cầm ô ra sao hay khách hàng lớn tuổi đọc nhãn hàng thế nào.",
        blank: { answer: "observant", hint: "tinh ý, giỏi quan sát (1 từ)" },
      },
      {
        speaker: "Lecturer",
        text: "Being perceptive about small human frustrations sparks far better solutions than chasing flashy trends.",
        vi: "Nhạy bén trước những bất tiện nhỏ của con người khơi ra giải pháp tốt hơn nhiều so với chạy theo trào lưu hào nhoáng.",
        blank: { answer: "perceptive", hint: "nhạy bén, sâu sắc (1 từ)" },
      },
      {
        speaker: "Lecturer",
        text: "Carry a pocket notebook this week and jot down five everyday annoyances you notice.",
        vi: "Tuần này hãy mang sổ tay bỏ túi và ghi lại năm điều bất tiện thường ngày bạn để ý thấy.",
      },
    ],
    mainIdea: {
      question: "Giảng viên nhấn mạnh nguồn gốc thật sự của các thiết kế sáng tạo là gì?",
      options: [
        "Chờ cảm hứng bất chợt trong căn phòng trống.",
        "Quan sát tinh ý và nhạy bén với những bất tiện nhỏ trong đời sống hằng ngày.",
        "Sao chép các trào lưu thiết kế nổi tiếng trên mạng.",
        "Chỉ thiết kế sản phẩm dành riêng cho người trẻ.",
      ],
      correctIndex: 1,
      explanation:
        "Giảng viên cho thấy sự tinh ý và nhạy bén trước những bất tiện đời thực là chất liệu tạo nên sáng chế hữu ích.",
    },
  },
  {
    id: "u08-l6",
    unitId: "u08",
    lessonTag: "Review – Ôn tập cuối Unit 8",
    title: "Finding Motivation Mid-Semester",
    context: "Hai bạn học cùng bàn cách lấy lại tinh thần học giữa học kỳ.",
    lines: [
      {
        speaker: "Binh",
        text: "My motivation dropped off a cliff after midterms—I barely want to open my laptop.",
        vi: "Động lực của mình tụt dốc không phanh sau thi giữa kỳ—mình chẳng muốn mở máy tính lên nữa.",
        blank: { answer: "motivation", hint: "động lực (1 từ)" },
      },
      {
        speaker: "Chi",
        text: "Let us challenge ourselves gently this week: forty-five minutes at the library café, then a quick walk.",
        vi: "Tuần này tụi mình thử thách bản thân nhẹ nhàng nhé: bốn mươi lăm phút ở quán cà phê thư viện rồi đi dạo ngắn.",
        blank: { answer: "challenge ourselves", hint: "thử thách bản thân (2 từ)" },
      },
      {
        speaker: "Binh",
        text: "That sounds doable! Studying with someone who helps me stay organized always keeps me honest.",
        vi: "Nghe khả thi đấy! Học cùng người giúp mình giữ ngăn nắp lúc nào cũng làm mình nghiêm túc hơn.",
        blank: { answer: "stay organized", hint: "giữ ngăn nắp, có tổ chức (2 từ)" },
      },
      {
        speaker: "Chi",
        text: "Deal—see you at nine tomorrow with one realistic task each.",
        vi: "Chốt nhé—hẹn chín giờ sáng mai, mỗi đứa mang đúng một đầu việc thực tế.",
      },
    ],
    mainIdea: {
      question: "Bình và Chi thống nhất cách gì để lấy lại nhịp học sau giữa kỳ?",
      options: [
        "Nghỉ học hẳn một tuần để đi du lịch xa.",
        "Hẹn học cùng nhau theo phiên ngắn 45 phút với mục tiêu thực tế rồi đi dạo thư giãn.",
        "Đăng ký thêm hai khóa học mới để tạo áp lực.",
        "Học liên tục 6 tiếng mỗi tối ở ký túc xá.",
      ],
      correctIndex: 1,
      explanation:
        "Cả hai chọn cách nhẹ nhàng, thực tế: học chung 45 phút với một nhiệm vụ rõ ràng rồi đi dạo.",
    },
  },

  /* ===================== UNIT 9: WHAT LIES AHEAD? ===================== */
  {
    id: "u09-l1",
    unitId: "u09",
    lessonTag: "Preview – Dự đoán về tương lai",
    title: "Envisioning Tomorrow's Classrooms",
    context: "Hội thoại giữa hai sinh viên về những thay đổi của đại học trong 10 năm tới.",
    lines: [
      {
        speaker: "Nam",
        text: "How do you envision university classrooms ten years from now?",
        vi: "Cậu hình dung lớp học đại học mười năm nữa sẽ như thế nào?",
        blank: { answer: "envision", hint: "hình dung, mường tượng (1 từ)" },
      },
      {
        speaker: "Mai",
        text: "I predict that printed paper handouts will nearly vanish, while interactive labs become much more common.",
        vi: "Mình dự đoán tài liệu giấy phát tay sẽ gần như biến mất, còn phòng thực hành tương tác sẽ phổ biến hơn nhiều.",
        blank: { answer: "predict", hint: "dự đoán (1 từ)" },
      },
      {
        speaker: "Nam",
        text: "True, hybrid seminars are bound to catch on even faster as remote tools improve.",
        vi: "Đúng thế, hội thảo kết hợp trực tuyến chắc chắn sẽ càng phổ biến khi công cụ từ xa cải thiện.",
        blank: { answer: "catch on", hint: "trở nên phổ biến (2 từ)" },
      },
      {
        speaker: "Mai",
        text: "Still, nothing replaces debating ideas face to face over coffee after class.",
        vi: "Dù vậy, chẳng gì thay thế được việc tranh luận ý tưởng trực tiếp bên ly cà phê sau giờ học.",
      },
    ],
    mainIdea: {
      question: "Nam và Mai dự đoán lớp học đại học tương lai sẽ thay đổi ra sao?",
      options: [
        "Trường đại học sẽ đóng cửa hoàn toàn mọi lớp học trực tiếp.",
        "Tài liệu giấy giảm mạnh và lớp học kết hợp trực tuyến phổ biến hơn, nhưng tương tác trực tiếp vẫn rất giá trị.",
        "Sinh viên sẽ quay lại chỉ dùng sách giấy và bảng phấn.",
        "Công nghệ từ xa sẽ không còn được sử dụng sau 10 năm nữa.",
      ],
      correctIndex: 1,
      explanation:
        "Cả hai dự đoán số hóa và học kết hợp sẽ phổ biến mạnh, đồng thời khẳng định trao đổi trực tiếp vẫn không thể thay thế.",
    },
  },
  {
    id: "u09-l2",
    unitId: "u09",
    lessonTag: "Lesson 1 – Tính khả thi của công nghệ",
    title: "Evaluating Self-Driving Shuttles",
    context: "Hai sinh viên kỹ thuật trao đổi về xe buýt tự lái trong khuôn viên trường.",
    lines: [
      {
        speaker: "Huy",
        text: "Five years ago, driverless campus shuttles sounded completely far-fetched to me.",
        vi: "Năm năm trước, xe buýt tự lái trong khuôn viên trường nghe hoàn toàn xa vời với mình.",
        blank: { answer: "far-fetched", hint: "xa vời, khó tin (1 từ ghép)" },
      },
      {
        speaker: "An",
        text: "Now on slow, mapped campus loops, they are actually quite feasible.",
        vi: "Giờ trên các tuyến nội khu tốc độ chậm có bản đồ sẵn, chúng thực sự khá khả thi.",
        blank: { answer: "feasible", hint: "khả thi (1 từ)" },
      },
      {
        speaker: "Huy",
        text: "Do you think human bus drivers will become a thing of the past soon?",
        vi: "Cậu có nghĩ tài xế xe buýt sẽ sớm trở thành chuyện của quá khứ không?",
        blank: { answer: "a thing of the past", hint: "chuyện của quá khứ (5 từ)" },
      },
      {
        speaker: "An",
        text: "Not on chaotic downtown streets during rush hour—human judgment is still hard to beat.",
        vi: "Không đâu, trên phố trung tâm đông đúc giờ cao điểm thì phán đoán của con người vẫn rất khó thay thế.",
      },
    ],
    mainIdea: {
      question: "An đánh giá tính khả thi của xe buýt tự lái như thế nào?",
      options: [
        "Xe tự lái đã sẵn sàng thay thế toàn bộ tài xế ở mọi tuyến phố đông đúc.",
        "Xe tự lái khả thi trên tuyến nội khu tốc độ chậm, nhưng tài xế con người vẫn cần thiết ở đường phố phức tạp.",
        "Xe tự lái hoàn toàn không thể hoạt động kể cả trong khuôn viên trường.",
        "Tài xế xe buýt sẽ biến mất trong vòng hai năm tới.",
      ],
      correctIndex: 1,
      explanation:
        "An phân tích rõ xe tự lái hợp với tuyến nội khu chậm đã lập bản đồ, còn đường phố đông đúc vẫn cần phán đoán con người.",
    },
  },
  {
    id: "u09-l3",
    unitId: "u09",
    lessonTag: "Lesson 2 – Ứng dụng công nghệ mới",
    title: "Virtual Reality in Medical School",
    context: "Đoạn phóng sự ngắn về ứng dụng thực tế ảo trong đào tạo bác sĩ trẻ.",
    lines: [
      {
        speaker: "Reporter",
        text: "At this teaching hospital, medical students slip on virtual reality headsets before ever holding a scalpel.",
        vi: "Tại bệnh viện thực hành này, sinh viên y khoa đeo kính thực tế ảo trước khi từng cầm dao mổ thật.",
        blank: { answer: "virtual reality", hint: "thực tế ảo (2 từ)" },
      },
      {
        speaker: "Reporter",
        text: "The software lets them rehearse rare complications twenty times safely without risking a patient.",
        vi: "Phần mềm cho phép họ diễn tập các biến chứng hiếm hai mươi lần an toàn mà không gây rủi ro cho bệnh nhân.",
      },
      {
        speaker: "Reporter",
        text: "Instructors are also studying how remote surgery could connect city specialists with island clinics.",
        vi: "Các giảng viên cũng đang nghiên cứu cách phẫu thuật từ xa có thể nối bác sĩ chuyên khoa thành phố với trạm y tế đảo xa.",
        blank: { answer: "remote surgery", hint: "phẫu thuật từ xa (2 từ)" },
      },
      {
        speaker: "Reporter",
        text: "Still, every breakthrough must pass strict clinical testing before entering daily care.",
        vi: "Dù vậy, mọi bước đột phá đều phải qua kiểm nghiệm lâm sàng nghiêm ngặt trước khi đưa vào điều trị hằng ngày.",
        blank: { answer: "breakthrough", hint: "bước đột phá (1 từ)" },
      },
    ],
    mainIdea: {
      question: "Lợi ích chính của kính thực tế ảo đối với sinh viên y khoa trong bản tin là gì?",
      options: [
        "Giúp sinh viên tốt nghiệp mà không cần thực tập tại bệnh viện.",
        "Cho phép luyện tập lặp lại nhiều lần các ca biến chứng hiếm một cách an toàn trước khi mổ thật.",
        "Thay thế hoàn toàn vai trò của giảng viên y khoa.",
        "Giảm giá thuốc điều trị tại các trạm y tế đảo xa.",
      ],
      correctIndex: 1,
      explanation:
        "Thực tế ảo giúp sinh viên diễn tập nhiều lần tình huống hiếm mà không gây nguy hiểm cho bệnh nhân, trước khi kiểm nghiệm lâm sàng nghiêm ngặt.",
    },
  },
  {
    id: "u09-l4",
    unitId: "u09",
    lessonTag: "Lesson 3 – Bảo vệ môi trường tương lai",
    title: "Shrinking a Dorm's Carbon Footprint",
    context: "Hai đại diện ký túc xá trao đổi về dự án tiết kiệm năng lượng.",
    lines: [
      {
        speaker: "Minh",
        text: "Our dorm committee wants to shrink our building's carbon footprint by twenty percent this year.",
        vi: "Ban quản lý ký túc xá tụi mình muốn giảm hai mươi phần trăm dấu chân carbon của tòa nhà năm nay.",
        blank: { answer: "carbon footprint", hint: "dấu chân carbon (2 từ)" },
      },
      {
        speaker: "Trang",
        text: "Installing rooftop panels for renewable energy sounds exciting, though it takes university funding.",
        vi: "Lắp tấm pin mái nhà cho năng lượng tái tạo nghe hấp dẫn, nhưng cần kinh phí từ trường.",
        blank: { answer: "renewable energy", hint: "năng lượng tái tạo (2 từ)" },
      },
      {
        speaker: "Minh",
        text: "Right, so while waiting for approval, we can immediately conserve power with motion-sensor hallway lights.",
        vi: "Đúng vậy, nên trong lúc chờ duyệt, tụi mình có thể tiết kiệm điện ngay bằng đèn cảm biến chuyển động ở hành lang.",
        blank: { answer: "conserve", hint: "tiết kiệm, bảo tồn (1 từ)" },
      },
      {
        speaker: "Trang",
        text: "And clear bins on every floor will make it far easier for students to recycle bottles properly.",
        vi: "Và đặt thùng phân loại rõ ràng ở mỗi tầng sẽ giúp sinh viên tái chế chai lọ đúng cách dễ hơn nhiều.",
      },
    ],
    mainIdea: {
      question: "Kế hoạch xanh của ký túc xá kết hợp hai hướng giải pháp nào?",
      options: [
        "Tắt toàn bộ điện ký túc xá sau 9 giờ tối.",
        "Đề xuất điện mặt trời dài hạn đồng thời triển khai ngay đèn cảm biến tiết kiệm điện và thùng tái chế.",
        "Chỉ chờ nhà trường cấp vốn mới bắt đầu hành động.",
        "Cấm sinh viên mang đồ nhựa vào khu ký túc xá.",
      ],
      correctIndex: 1,
      explanation:
        "Trong lúc chờ duyệt ngân sách năng lượng tái tạo, ký túc xá hành động ngay bằng đèn cảm biến hành lang và thùng phân loại tái chế.",
    },
  },
  {
    id: "u09-l5",
    unitId: "u09",
    lessonTag: "Lesson 4 – Xu hướng dân số và xã hội",
    title: "Reading Demographic Trends",
    context: "Đoạn thuyết trình ngắn môn xã hội học về thay đổi cơ cấu dân cư.",
    lines: [
      {
        speaker: "Student",
        text: "Look at the blue line on this chart—the clearest trend is rapid growth in residents over sixty-five.",
        vi: "Hãy nhìn đường màu xanh trên biểu đồ—xu hướng rõ nhất là sự tăng nhanh của cư dân trên sáu mươi lăm tuổi.",
        blank: { answer: "trend", hint: "xu hướng (1 từ)" },
      },
      {
        speaker: "Student",
        text: "These national statistics explain why hospitals are training far more physical therapists and home-care nurses.",
        vi: "Những số liệu thống kê quốc gia này giải thích vì sao bệnh viện đào tạo nhiều kỹ thuật viên vật lý trị liệu và điều dưỡng tại nhà hơn hẳn.",
        blank: { answer: "statistics", hint: "số liệu thống kê (1 từ)" },
      },
      {
        speaker: "Student",
        text: "Understanding local demographics also helps cities build libraries and transit stops that welcome every generation.",
        vi: "Hiểu cơ cấu dân số địa phương cũng giúp thành phố xây thư viện và trạm xe chào đón mọi thế hệ.",
        blank: { answer: "demographics", hint: "cơ cấu/số liệu dân số (1 từ)" },
      },
      {
        speaker: "Student",
        text: "Good data lets communities plan calmly decades in advance.",
        vi: "Dữ liệu tốt giúp cộng đồng lên kế hoạch bình tĩnh trước hàng thập kỷ.",
      },
    ],
    mainIdea: {
      question: "Sinh viên thuyết trình muốn chứng minh vai trò gì của số liệu dân số?",
      options: [
        "Số liệu dân số chỉ hữu ích cho các nhà sử học nghiên cứu quá khứ.",
        "Dữ liệu về xu hướng già hóa giúp ngành y tế và đô thị chủ động đào tạo nhân lực, quy hoạch phù hợp từ sớm.",
        "Tỷ lệ người cao tuổi tại các thành phố đang giảm mạnh.",
        "Bệnh viện đang cắt giảm số lượng điều dưỡng chăm sóc tại nhà.",
      ],
      correctIndex: 1,
      explanation:
        "Số liệu thống kê dân số giúp bệnh viện và thành phố chuẩn bị nhân lực chăm sóc cùng hạ tầng thân thiện mọi thế hệ.",
    },
  },
  {
    id: "u09-l6",
    unitId: "u09",
    lessonTag: "Review – Ôn tập cuối Unit 9",
    title: "Green Jobs in Developing Countries",
    context: "Đoạn bình luận ngắn về cơ hội việc làm tương lai tại các nước đang phát triển.",
    lines: [
      {
        speaker: "Narrator",
        text: "Rapid population growth in many developing countries brings huge demand for cleaner buses and reliable power grids.",
        vi: "Sự gia tăng dân số nhanh ở nhiều quốc gia đang phát triển kéo theo nhu cầu khổng lồ về xe buýt sạch hơn và lưới điện ổn định.",
        blank: { answer: "population growth", hint: "sự gia tăng dân số (2 từ)" },
      },
      {
        speaker: "Narrator",
        text: "Instead of copying old polluting factories, younger cities are bound to invest directly in solar storage and electric bikes.",
        vi: "Thay vì sao chép các nhà máy gây ô nhiễm cũ, các thành phố trẻ chắc chắn sẽ đầu tư thẳng vào lưu trữ năng lượng mặt trời và xe đạp điện.",
        blank: { answer: "bound to", hint: "chắc chắn sẽ (2 từ)" },
      },
      {
        speaker: "Narrator",
        text: "That shift means technicians who learn clean-energy maintenance today will enjoy strong career prospects.",
        vi: "Bước chuyển đó nghĩa là kỹ thuật viên học bảo trì năng lượng sạch hôm nay sẽ có triển vọng nghề nghiệp vững vàng.",
        blank: { answer: "career prospects", hint: "triển vọng nghề nghiệp (2 từ)" },
      },
      {
        speaker: "Narrator",
        text: "Future-ready skills grow where urgent local needs meet smarter technology.",
        vi: "Kỹ năng sẵn sàng cho tương lai lớn lên ở nơi nhu cầu địa phương cấp thiết gặp công nghệ thông minh hơn.",
      },
    ],
    mainIdea: {
      question: "Đoạn bình luận nhìn nhận xu hướng phát triển ở các nước đang phát triển như thế nào?",
      options: [
        "Họ buộc phải xây dựng thêm nhiều nhà máy cũ gây ô nhiễm.",
        "Họ có cơ hội đi thẳng vào công nghệ sạch và mở ra nhiều việc làm vững vàng cho kỹ thuật viên năng lượng mới.",
        "Dân số tăng nhanh làm biến mất hoàn toàn nhu cầu giao thông công cộng.",
        "Kỹ năng bảo trì năng lượng sạch không còn cần thiết trong tương lai.",
      ],
      correctIndex: 1,
      explanation:
        "Nhu cầu hạ tầng sạch ở các nước đang phát triển thúc đẩy đầu tư năng lượng mặt trời, xe điện và mở rộng triển vọng việc làm kỹ thuật xanh.",
    },
  },

  /* ===================== UNIT 10: AN INTERCONNECTED WORLD ===================== */
  {
    id: "u10-l1",
    unitId: "u10",
    lessonTag: "Preview – Tiếng Anh là ngôn ngữ toàn cầu",
    title: "Using English as a Global Bridge",
    context: "Hai bạn sinh viên trao đổi sau buổi giao lưu trực tuyến với sinh viên Ba Lan và Nhật Bản.",
    lines: [
      {
        speaker: "Ha",
        text: "Nobody in our breakout room was a native speaker, yet we discussed our design project effortlessly!",
        vi: "Trong phòng thảo luận nhóm chẳng có ai là người bản ngữ, vậy mà tụi mình bàn dự án thiết kế cực kỳ trôi chảy!",
        blank: { answer: "native speaker", hint: "người bản ngữ (2 từ)" },
      },
      {
        speaker: "Long",
        text: "That is the beauty of English as a lingua franca—everyone focused on clear ideas rather than perfect accents.",
        vi: "Đó là cái hay của tiếng Anh với vai trò ngôn ngữ chung—ai cũng tập trung vào ý tưởng rõ ràng thay vì giọng hoàn hảo.",
        blank: { answer: "lingua franca", hint: "ngôn ngữ chung quốc tế (2 từ)" },
      },
      {
        speaker: "Ha",
        text: "I used to be on the fence about joining international clubs because I worried about my pronunciation.",
        vi: "Trước mình cứ phân vân chuyện tham gia câu lạc bộ quốc tế vì lo phát âm của mình.",
        blank: { answer: "on the fence", hint: "còn phân vân, lưỡng lự (3 từ)" },
      },
      {
        speaker: "Long",
        text: "Now you see how welcoming an interconnected classroom really is.",
        vi: "Giờ cậu thấy một lớp học kết nối toàn cầu cởi mở đến thế nào rồi đấy.",
      },
    ],
    mainIdea: {
      question: "Trải nghiệm giao lưu trực tuyến đã làm thay đổi suy nghĩ gì của Hà?",
      options: [
        "Hà nhận ra chỉ người bản ngữ mới thảo luận dự án hiệu quả.",
        "Hà hết ngại phát âm vì thấy tiếng Anh toàn cầu đề cao ý tưởng rõ ràng và tinh thần cởi mở.",
        "Hà quyết định rời câu lạc bộ quốc tế để tự học ngữ pháp.",
        "Hà thấy làm việc nhóm trực tuyến với sinh viên nước ngoài quá khó hiểu.",
      ],
      correctIndex: 1,
      explanation:
        "Buổi thảo luận trôi chảy giữa các sinh viên không phải bản ngữ giúp Hà hết phân vân và tự tin hơn với giao tiếp quốc tế.",
    },
  },
  {
    id: "u10-l2",
    unitId: "u10",
    lessonTag: "Lesson 1 – Phản ứng trước tin tức toàn cầu",
    title: "Following Supply-Chain News",
    context: "Hai sinh viên kinh tế trao đổi về một bản tin thời sự thương mại.",
    lines: [
      {
        speaker: "Son",
        text: "Did you hear the canal blockage might bring about higher shipping fees across Asia next month?",
        vi: "Cậu nghe tin vụ tắc kênh đào có thể gây ra phí vận chuyển cao hơn khắp châu Á tháng tới chưa?",
        blank: { answer: "bring about", hint: "gây ra, mang lại (2 từ)" },
      },
      {
        speaker: "Vy",
        text: "Yes, and several small electronics firms had to come up with rail routes so they would not miss deliveries.",
        vi: "Rồi, và vài hãng điện tử nhỏ phải nghĩ ra tuyến đường sắt để không trễ đơn giao hàng.",
        blank: { answer: "come up with", hint: "nghĩ ra (3 từ)" },
      },
      {
        speaker: "Son",
        text: "Hopefully they can carry out their contracts without having to lay off factory workers.",
        vi: "Hy vọng họ thực hiện được hợp đồng mà không phải cho công nhân nhà máy nghỉ việc.",
        blank: { answer: "lay off", hint: "cho thôi việc (2 từ)" },
      },
      {
        speaker: "Vy",
        text: "It is wild how one shipping bottleneck halfway across the world shows up in local store prices.",
        vi: "Đáng ngạc nhiên thật khi một điểm nghẽn vận tải nửa vòng trái đất lại hiện ngay trên giá ở cửa hàng địa phương.",
      },
    ],
    mainIdea: {
      question: "Các doanh nghiệp điện tử nhỏ phản ứng thế nào trước sự cố tắc nghẽn kênh đào?",
      options: [
        "Ngừng hoàn toàn mọi hoạt động giao hàng trong tháng tới.",
        "Tìm tuyến vận chuyển thay thế bằng đường sắt để kịp giao đơn và giữ việc làm cho công nhân.",
        "Tăng gấp đôi số lượng nhân công ngay lập tức.",
        "Bỏ qua bản tin vì kênh đào ở quá xa châu Á.",
      ],
      correctIndex: 1,
      explanation:
        "Họ chủ động tìm tuyến đường sắt thay thế nhằm hoàn thành hợp đồng và tránh phải cắt giảm nhân sự.",
    },
  },
  {
    id: "u10-l3",
    unitId: "u10",
    lessonTag: "Lesson 2 – Tác động của hàng nhập khẩu",
    title: "Comparing Imported and Local Coffee",
    context: "Cuộc trò chuyện tại một quán cà phê giữa hai người bạn.",
    lines: [
      {
        speaker: "Mai",
        text: "I came across a great local roaster yesterday—their beans rival the expensive European imports.",
        vi: "Hôm qua mình tình cờ bắt gặp một xưởng rang địa phương tuyệt lắm—hạt của họ sánh ngang hàng nhập khẩu châu Âu đắt tiền.",
        blank: { answer: "came across", hint: "tình cờ bắt gặp (2 từ)" },
      },
      {
        speaker: "Paul",
        text: "Really? It seems like international competition pushed domestic products to raise their quality.",
        vi: "Thật sao? Có vẻ sự cạnh tranh quốc tế đã thúc đẩy sản phẩm trong nước nâng cao chất lượng.",
        blank: { answer: "domestic products", hint: "sản phẩm trong nước (2 từ)" },
      },
      {
        speaker: "Mai",
        text: "Exactly. The owner said healthy competition forced them to label harvest dates and roast fresher batches.",
        vi: "Chính xác. Chủ xưởng bảo cạnh tranh lành mạnh buộc họ ghi rõ ngày thu hoạch và rang mẻ mới hơn.",
        blank: { answer: "competition", hint: "sự cạnh tranh (1 từ)" },
      },
      {
        speaker: "Paul",
        text: "Count me in—let us pick up a bag there this weekend to support neighborhood growers.",
        vi: "Cho mình đi cùng với—cuối tuần này ghé mua một gói để ủng hộ người trồng địa phương nhé.",
      },
    ],
    mainIdea: {
      question: "Cạnh tranh quốc tế đã tạo tác động tích cực nào cho xưởng rang cà phê địa phương?",
      options: [
        "Khiến xưởng phải đóng cửa vì không bán được hàng.",
        "Thúc đẩy xưởng nâng chuẩn chất lượng, ghi rõ ngày thu hoạch và rang mẻ tươi hơn.",
        "Buộc xưởng chỉ bán hạt nhập khẩu từ châu Âu.",
        "Làm giá cà phê nội địa tăng cao hơn cả hàng nhập.",
      ],
      correctIndex: 1,
      explanation:
        "Áp lực cạnh tranh lành mạnh thúc đẩy xưởng cà phê trong nước cải thiện minh bạch ngày thu hoạch và chất lượng rang.",
    },
  },
  {
    id: "u10-l4",
    unitId: "u10",
    lessonTag: "Lesson 3 – Lợi và hại của toàn cầu hóa",
    title: "Debating Globalization in Class",
    context: "Tóm tắt ngắn hai góc nhìn trong buổi thảo luận lớp về toàn cầu hóa.",
    lines: [
      {
        speaker: "Student A",
        text: "From an economic angle, globalization brought better ports, modern infrastructure, and steady job growth to our province.",
        vi: "Từ góc độ kinh tế, toàn cầu hóa mang lại cảng tốt hơn, cơ sở hạ tầng hiện đại và tăng trưởng việc làm ổn định cho tỉnh mình.",
        blank: { answer: "infrastructure", hint: "cơ sở hạ tầng (1 từ)" },
      },
      {
        speaker: "Student B",
        text: "I agree on prosperity, yet I still worry about homogenization when identical chain stores crowd out family markets.",
        vi: "Mình đồng ý về sự thịnh vượng, nhưng mình vẫn lo sự đồng nhất hóa khi chuỗi cửa hàng giống hệt nhau lấn át chợ gia đình.",
        blank: { answer: "homogenization", hint: "sự đồng nhất hóa (1 từ)" },
      },
      {
        speaker: "Student A",
        text: "Fair point. Maybe smart city investment should pair global tech parks with protected heritage streets.",
        vi: "Có lý đấy. Có lẽ đầu tư đô thị thông minh nên kết hợp khu công nghệ toàn cầu với các tuyến phố di sản được bảo tồn.",
        blank: { answer: "investment", hint: "sự đầu tư (1 từ)" },
      },
      {
        speaker: "Student B",
        text: "Yes! Growth works best when global opportunity and local character support each other.",
        vi: "Đúng rồi! Tăng trưởng đẹp nhất khi cơ hội toàn cầu và bản sắc địa phương cùng nâng đỡ nhau.",
      },
    ],
    mainIdea: {
      question: "Hai sinh viên đạt được điểm đồng thuận nào về toàn cầu hóa?",
      options: [
        "Nên đóng cửa toàn bộ khu công nghệ để giữ chợ truyền thống.",
        "Phát triển bền vững nhất là kết hợp đầu tư hạ tầng hiện đại với bảo tồn bản sắc địa phương.",
        "Sự đồng nhất hóa hoàn toàn không ảnh hưởng đến phố cổ.",
        "Toàn cầu hóa không mang lại tăng trưởng việc làm nào.",
      ],
      correctIndex: 1,
      explanation:
        "Cả hai thống nhất kết hợp khu công nghệ/đầu tư hiện đại với các tuyến phố di sản được bảo vệ để cơ hội toàn cầu và bản sắc cùng song hành.",
    },
  },
  {
    id: "u10-l5",
    unitId: "u10",
    lessonTag: "Lesson 4 – Vượt qua sốc văn hóa",
    title: "Adjusting to Life as an Exchange Student",
    context: "Cuộc gọi video giữa một du học sinh tháng thứ hai và chị gái ở Việt Nam.",
    lines: [
      {
        speaker: "Linh",
        text: "How are you settling in now? Last week you sounded a little homesick.",
        vi: "Em ổn định hơn chưa? Tuần trước nghe giọng em có vẻ hơi nhớ nhà.",
        blank: { answer: "homesick", hint: "nhớ nhà (1 từ)" },
      },
      {
        speaker: "Minh",
        text: "Much better! I realized that feeling drained after tiny errands was just normal culture shock.",
        vi: "Đỡ hơn nhiều rồi ạ! Em nhận ra cảm giác mệt sau mấy việc lặt vặt chỉ là sốc văn hóa bình thường thôi.",
        blank: { answer: "culture shock", hint: "sốc văn hóa (2 từ)" },
      },
      {
        speaker: "Linh",
        text: "What helped you adapt to the new routine?",
        vi: "Điều gì giúp em thích nghi với nhịp sống mới thế?",
        blank: { answer: "adapt to", hint: "thích nghi với (2 từ)" },
      },
      {
        speaker: "Minh",
        text: "Cooking Vietnamese soup for my roommates while learning their local dishes and table etiquette made the apartment feel like home.",
        vi: "Nấu canh Việt cho bạn cùng phòng đồng thời học món địa phương và phép lịch sự bàn ăn của họ khiến căn hộ ấm cúng như ở nhà.",
      },
    ],
    mainIdea: {
      question: "Minh đã vượt qua giai đoạn nhớ nhà và sốc văn hóa bằng cách nào?",
      options: [
        "Chuyển ra ở riêng một mình để tránh khác biệt văn hóa.",
        "Hiểu đó là sốc văn hóa bình thường và chủ động giao lưu ẩm thực, học phép lịch sự cùng bạn cùng phòng.",
        "Chỉ gọi điện về nhà mỗi ngày và không ra ngoài.",
        "Xin rút ngắn thời gian trao đổi sớm một tháng.",
      ],
      correctIndex: 1,
      explanation:
        "Minh nhận diện đúng sốc văn hóa và kết nối với bạn cùng phòng qua việc chia sẻ món Việt lẫn học món và phép lịch sự địa phương.",
    },
  },
  {
    id: "u10-l6",
    unitId: "u10",
    lessonTag: "Review – Ôn tập cuối Unit 10",
    title: "Picking Up Phrases in a New City",
    context: "Đoạn chia sẻ kinh nghiệm học ngoại ngữ khi đi thực tập nước ngoài.",
    lines: [
      {
        speaker: "Narrator",
        text: "Before flying to Madrid for a two-month workshop, I only knew ten textbook greetings.",
        vi: "Trước khi bay sang Madrid dự tập huấn hai tháng, tôi chỉ biết đúng mười câu chào trong sách giáo khoa.",
      },
      {
        speaker: "Narrator",
        text: "Buying fresh bread at the same corner bakery every morning helped me pick up a language far faster than memorizing apps.",
        vi: "Mua bánh mì tươi ở cùng một tiệm góc phố mỗi sáng giúp tôi học ngôn ngữ tự nhiên nhanh hơn nhiều so với chỉ học thuộc trên ứng dụng.",
        blank: { answer: "pick up a language", hint: "học ngôn ngữ qua tiếp xúc tự nhiên (4 từ)" },
      },
      {
        speaker: "Narrator",
        text: "When the baker spoke quickly, I listened for key words and used context to figure out the rest.",
        vi: "Khi người thợ bánh nói nhanh, tôi nghe từ khóa chính và dựa vào ngữ cảnh để hiểu ra phần còn lại.",
        blank: { answer: "figure out", hint: "hiểu ra, đoán ra (2 từ)" },
      },
      {
        speaker: "Narrator",
        text: "By week six, I stopped putting off small talk and made two genuine neighborhood friends.",
        vi: "Đến tuần thứ sáu, tôi không còn trì hoãn việc bắt chuyện nữa và kết được hai người bạn khu phố thân thiết.",
        blank: { answer: "putting off", hint: "trì hoãn (2 từ)" },
      },
    ],
    mainIdea: {
      question: "Thói quen nào giúp người nói tiến bộ ngoại ngữ nhanh nhất khi ở Madrid?",
      options: [
        "Chỉ học thuộc lòng danh sách từ vựng trên ứng dụng điện thoại mỗi tối.",
        "Giao tiếp thực tế mỗi sáng ở tiệm bánh quen và dựa vào từ khóa cùng ngữ cảnh để hiểu ý.",
        "Nhờ bạn đi mua đồ hộ để tránh phải nói chuyện với người bản xứ.",
        "Ghi âm lại toàn bộ bài giảng rồi dịch từng từ ở nhà.",
      ],
      correctIndex: 1,
      explanation:
        "Thực hành giao tiếp đời thực mỗi sáng tại tiệm bánh quen giúp người nói tiếp thu ngôn ngữ tự nhiên và kết thêm bạn mới.",
    },
  },
];
