import os
import json
from flask import Flask, render_template, request, jsonify
from google import genai
from google.genai.errors import APIError

# Flask 앱 설정
app = Flask(__name__)

# TODO 리스트 데이터 (메모리 저장)
todos = {
    'todo': [],
    'in_progress': [],
    'done': []
}

# --- Gemini API 클라이언트 초기화 ---
try:
    client = genai.Client()
except Exception as e:
    print(f"Gemini Client 초기화 오류: {e}")
    client = None

# Gemini API 요청을 위한 시스템 프롬프트 (JSON 출력 강제)
SYSTEM_PROMPT = """
당신은 한국어 할 일(Todo) 목록을 구조화된 JSON 형식으로 파싱하는 AI 어시스턴트입니다.
사용자가 입력한 할 일 텍스트에서 '시간', '장소', '활동'의 세 가지 필드를 **반드시** 추출해야 합니다.
텍스트에 세 가지 필드 외의 다른 정보가 있다면, 해당 정보를 별도의 필드 이름과 값으로 그대로 JSON에 추가해야 합니다.
**'시간', '장소', '활동'** 필드가 텍스트에 명시적으로 없으면 **"미정"** 문자열로 처리하여 JSON에 포함해야 합니다.

**출력 형식은 오직 JSON이어야 하며, 다른 설명이나 텍스트를 포함하지 마세요.**
JSON 형식 예시:
{"시간": "오후 8시", "장소": "공지천", "활동": "운동"}
{"시간": "미정", "장소": "미정", "활동": "보고서 작성", "기한": "금요일"}
"""

def parse_task_with_gemini(task_text):
    """Gemini API를 호출하여 할 일 텍스트를 구조화된 JSON으로 파싱합니다."""
    if not client:
        return {"시간": "미정", "장소": "미정", "활동": task_text}
    
    try:
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=[task_text],
            config=genai.types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                response_mime_type="application/json",
            )
        )
        
        parsed_json = json.loads(response.text)
        return parsed_json
        
    except APIError as e:
        print(f"Gemini API 호출 오류: {e}")
        return {"시간": "미정", "장소": "미정", "활동": task_text}
    except json.JSONDecodeError as e:
        print(f"JSON 파싱 오류: {e}, 응답 텍스트: {response.text}")
        return {"시간": "미정", "장소": "미정", "활동": task_text}
    except Exception as e:
        print(f"알 수 없는 오류 발생: {e}")
        return {"시간": "미정", "장소": "미정", "활동": task_text}

def format_fields_to_string(fields):
    """필드 딕셔너리를 '키: 값 | 키: 값' 문자열 형식으로 변환합니다. (프론트엔드와 호환)"""
    ordered_keys = ['시간', '장소', '활동']
    task_parts = []
    
    # 시간, 장소, 활동 순서로 추가
    for key in ordered_keys:
        value = fields.get(key)
        if not value:
            value = '미정'
        task_parts.append(f"{key}: {value}")

    # 기타 필드 추가
    for key, value in fields.items():
        if key not in ordered_keys and value:
            task_parts.append(f"{key}: {value}")
            
    return ' | '.join(task_parts)

# --- Flask 라우트 ---

@app.route('/')
def index():
    """메인 TODO 리스트 페이지를 렌더링합니다."""
    return render_template('index.html', todos=todos)

@app.route('/add_task', methods=['POST'])
def add_task():
    """새 할 일을 추가하고 Gemini를 사용하여 파싱합니다."""
    data = request.json
    task_text = data.get('task')
    
    if not task_text:
        return jsonify({'status': 'error', 'message': '할 일 내용이 없습니다.'}), 400
        
    parsed_fields = parse_task_with_gemini(task_text)
    new_task_str = format_fields_to_string(parsed_fields)
    
    todos['todo'].append(new_task_str)
    
    return jsonify({'status': 'success', 'task': new_task_str})

@app.route('/update_task', methods=['POST'])
def update_task():
    """특정 할 일의 특정 필드를 업데이트합니다."""
    data = request.json
    index = data.get('index')
    column = data.get('column')
    field = data.get('field')
    value = data.get('value')
    
    if column not in todos or index is None or field is None or value is None:
        return jsonify({'status': 'error', 'message': '잘못된 요청 매개변수입니다.'}), 400

    try:
        index = int(index)
        current_task_str = todos[column][index]
        
        # 현재 문자열을 딕셔너리로 파싱
        current_fields = {}
        for part in current_task_str.split(' | '):
            if ': ' in part:
                k, v = part.split(': ', 1)
                current_fields[k.strip()] = v.strip()
        
        # 새 값으로 업데이트
        # value가 빈 문자열이면 필드를 삭제 (백엔드에서 문자열 재조합 시 제외됨)
        if value.strip() == '':
            current_fields.pop(field, None)
        else:
            current_fields[field] = value
        
        # 다시 문자열로 변환하고 저장
        updated_task_str = format_fields_to_string(current_fields)
        todos[column][index] = updated_task_str
        
        return jsonify({'status': 'success', 'task': updated_task_str})
    except IndexError:
        return jsonify({'status': 'error', 'message': '잘못된 인덱스입니다.'}), 404
    except Exception as e:
        print(f"업데이트 중 오류 발생: {e}")
        return jsonify({'status': 'error', 'message': '서버 오류가 발생했습니다.'}), 500

@app.route('/update_tasks', methods=['POST'])
def update_tasks():
    """클라이언트로부터 전체 TODO 리스트 상태를 받아 업데이트합니다. (드래그 앤 드롭, 삭제 등에 사용)"""
    new_todos = request.json
    
    if isinstance(new_todos, dict) and all(k in new_todos for k in ['todo', 'in_progress', 'done']):
        todos.update(new_todos)
        return jsonify({'status': 'success'})
    else:
        return jsonify({'status': 'error', 'message': '잘못된 데이터 형식입니다.'}), 400

if __name__ == '__main__':
    if 'GEMINI_API_KEY' not in os.environ:
        print("🚨 경고: GEMINI_API_KEY 환경 변수가 설정되지 않았습니다. AI 파싱 기능이 작동하지 않습니다.")
    
    app.run(debug=True, host='0.0.0.0', port=5000)